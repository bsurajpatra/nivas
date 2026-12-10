/**
 * Visitor gate pass controller generating unique 6-digit codes and driving
 * guard check-in / check-out verification: Expected -> Checked In -> Checked Out.
 */
import crypto from "node:crypto";
import mongoose from "mongoose";
import { emitMailEvent, MAIL_EVENTS } from "../../../config/mailBus.js";
import {
  buildPaginationMeta,
  escapeRegex,
  parsePaginationQuery,
} from "../../../utils/pagination.js";
import User from "../../auth/models/User.js";
import VisitorPass from "../models/VisitorPass.js";

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

async function generateUniquePassCode() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = String(crypto.randomInt(100000, 1000000));
    const exists = await VisitorPass.exists({ passCode: code });
    if (!exists) return code;
  }
  throw new Error("Unable to generate a unique 6-digit visitor pass code.");
}

/**
 * POST /api/visitors (resident only)
 * Creates an Expected visitor pass with a unique 6-digit passCode (defaults to 24h validity).
 */
export async function createVisitorPass(req, res, next) {
  try {
    if (!req.user.flatId) {
      return res.status(400).json({
        success: false,
        message: "Resident account must be linked to a flat to issue visitor passes.",
      });
    }

    const { visitorName, visitorType, validFrom, validUntil } = req.body;
    if (!visitorName || !visitorType) {
      return res.status(400).json({
        success: false,
        message: "visitorName and visitorType are required.",
      });
    }

    const fromDate = validFrom ? new Date(validFrom) : new Date();
    const untilDate = validUntil
      ? new Date(validUntil)
      : new Date(fromDate.getTime() + TWENTY_FOUR_HOURS_MS);

    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(untilDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid validFrom or validUntil date.",
      });
    }

    if (untilDate <= fromDate) {
      return res.status(400).json({
        success: false,
        message: "validUntil must be later than validFrom.",
      });
    }

    const passCode = await generateUniquePassCode();
    const pass = await VisitorPass.create({
      flatId: req.user.flatId,
      createdBy: req.user.id,
      visitorName: String(visitorName).trim(),
      visitorType,
      passCode,
      validFrom: fromDate,
      validUntil: untilDate,
      status: "Expected",
    });

    const resident = await User.findById(req.user.id)
      .select("name email")
      .populate("flatId", "block flatNumber");

    if (resident?.email) {
      emitMailEvent(MAIL_EVENTS.VISITOR_PASS_CREATED, {
        to: resident.email,
        name: resident.name,
        visitorName: pass.visitorName,
        visitorType: pass.visitorType,
        passCode: pass.passCode,
        flatNumber: resident.flatId?.flatNumber || "",
        validUntil: pass.validUntil,
      });
    }

    return res.status(201).json({ success: true, pass });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/visitors
 * Residents see passes for their own flat; guards and admins see all passes.
 * Supports server-side pagination (?page, ?limit), ?scope=active|history, and ?search.
 */
export async function listVisitorPasses(req, res, next) {
  try {
    const baseMatch =
      req.user.role === "resident" && req.user.flatId
        ? { flatId: new mongoose.Types.ObjectId(req.user.flatId) }
        : req.user.role === "resident"
          ? { flatId: null }
          : {};

    const { scope, search } = req.query;
    const { isPaginated, page, limit, skip } = parsePaginationQuery(req.query);

    const [activeVisitorsCount, totalPassesCount] = await Promise.all([
      VisitorPass.countDocuments({ ...baseMatch, status: "Checked In" }),
      VisitorPass.countDocuments(baseMatch),
    ]);

    const scopedMatch = { ...baseMatch };
    if (scope === "active") {
      scopedMatch.status = "Checked In";
    }

    const pipeline = [
      { $match: scopedMatch },
      {
        $lookup: {
          from: "flats",
          localField: "flatId",
          foreignField: "_id",
          as: "flatDoc",
          pipeline: [{ $project: { block: 1, flatNumber: 1 } }],
        },
      },
      {
        $addFields: {
          flatId: { $ifNull: [{ $arrayElemAt: ["$flatDoc", 0] }, null] },
          lastActivityAt:
            scope === "active"
              ? { $ifNull: ["$checkInAt", { $ifNull: ["$updatedAt", "$createdAt"] }] }
              : {
                  $max: [
                    "$checkOutAt",
                    "$checkInAt",
                    "$updatedAt",
                    "$createdAt",
                  ],
                },
        },
      },
      { $project: { flatDoc: 0 } },
    ];

    const trimmedSearch = typeof search === "string" ? search.trim() : "";
    if (trimmedSearch) {
      const regex = new RegExp(escapeRegex(trimmedSearch), "i");
      pipeline.push({
        $match: {
          $or: [
            { visitorName: regex },
            { visitorType: regex },
            { passCode: regex },
            { status: regex },
            { "flatId.block": regex },
            { "flatId.flatNumber": regex },
          ],
        },
      });
    }

    pipeline.push({ $sort: { lastActivityAt: -1, createdAt: -1 } });
    pipeline.push({ $project: { lastActivityAt: 0 } });

    let passes = [];
    let pagination = null;

    if (isPaginated) {
      pipeline.push({
        $facet: {
          items: [{ $skip: skip }, { $limit: limit }],
          totalCount: [{ $count: "count" }],
        },
      });
      const [result] = await VisitorPass.aggregate(pipeline);
      passes = result?.items || [];
      const totalItems = result?.totalCount?.[0]?.count || 0;
      pagination = buildPaginationMeta(totalItems, page, limit);
    } else {
      passes = await VisitorPass.aggregate(pipeline);
    }

    return res.status(200).json({
      success: true,
      passes,
      counts: { activeVisitorsCount, totalPassesCount },
      pagination,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/visitors/lookup/:passCode (guard or admin)
 * Fetches visitor pass details by 6-digit code without mutating check-in/out state
 * (except marking an elapsed Expected pass as Expired).
 */
export async function lookupVisitorPass(req, res, next) {
  try {
    const rawCode = req.params?.passCode;
    const passCode = typeof rawCode === "string" ? rawCode.trim() : "";

    if (!/^\d{6}$/.test(passCode)) {
      return res.status(400).json({
        success: false,
        message: "A valid 6-digit passCode is required.",
      });
    }

    const pass = await VisitorPass.findOne({ passCode }).populate(
      "flatId",
      "block flatNumber"
    );
    if (!pass) {
      return res.status(404).json({
        success: false,
        message: "Visitor pass not found for this code.",
      });
    }

    if (pass.status === "Expected" && new Date() > pass.validUntil) {
      pass.status = "Expired";
      await pass.save();
    }

    return res.status(200).json({ success: true, pass });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/visitors/verify (guard or admin)
 * Checks in an Expected pass (within validity window) or checks out a Checked In pass.
 */
export async function verifyVisitorPass(req, res, next) {
  try {
    const rawCode = req.body?.passCode;
    const passCode = typeof rawCode === "string" ? rawCode.trim() : "";

    if (!/^\d{6}$/.test(passCode)) {
      return res.status(400).json({
        success: false,
        message: "A valid 6-digit passCode is required.",
      });
    }

    const pass = await VisitorPass.findOne({ passCode })
      .populate("flatId", "block flatNumber")
      .populate("createdBy", "name email");
    if (!pass) {
      return res.status(404).json({
        success: false,
        message: "Visitor pass not found for this code.",
      });
    }

    const now = new Date();

    if (pass.status === "Expected") {
      if (now > pass.validUntil) {
        pass.status = "Expired";
        await pass.save();
        return res.status(400).json({
          success: false,
          message: "Visitor pass has expired.",
        });
      }

      pass.status = "Checked In";
      pass.checkInAt = now;
      await pass.save();

      if (pass.createdBy?.email) {
        emitMailEvent(MAIL_EVENTS.VISITOR_CHECKED_IN, {
          to: pass.createdBy.email,
          name: pass.createdBy.name,
          visitorName: pass.visitorName,
          visitorType: pass.visitorType,
          passCode: pass.passCode,
          flatNumber: pass.flatId?.flatNumber || "",
          checkInAt: pass.checkInAt,
        });
      }

      return res.status(200).json({
        success: true,
        action: "checked_in",
        pass,
      });
    }

    if (pass.status === "Checked In") {
      pass.status = "Checked Out";
      pass.checkOutAt = now;
      await pass.save();

      if (pass.createdBy?.email) {
        emitMailEvent(MAIL_EVENTS.VISITOR_CHECKED_OUT, {
          to: pass.createdBy.email,
          name: pass.createdBy.name,
          visitorName: pass.visitorName,
          visitorType: pass.visitorType,
          passCode: pass.passCode,
          flatNumber: pass.flatId?.flatNumber || "",
          checkInAt: pass.checkInAt,
          checkOutAt: pass.checkOutAt,
        });
      }

      return res.status(200).json({
        success: true,
        action: "checked_out",
        pass,
      });
    }

    return res.status(400).json({
      success: false,
      message: `Pass cannot be verified because its status is "${pass.status}".`,
    });
  } catch (err) {
    return next(err);
  }
}
