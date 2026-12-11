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
import Flat from "../../auth/models/Flat.js";
import User from "../../auth/models/User.js";
import VisitorPass, {
  VISITOR_PASS_STATUSES,
  VISITOR_TYPES,
} from "../models/VisitorPass.js";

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
 * POST /api/visitors (resident or admin)
 * Creates an Expected visitor pass with a unique 6-digit passCode (defaults to 24h validity).
 * Residents are scoped to their linked flat; admins may create Society / Admin Office passes
 * (flatId null) or optionally target a specific flat.
 */
export async function createVisitorPass(req, res, next) {
  try {
    const { visitorName, visitorType, validFrom, validUntil, flatId } =
      req.body;
    if (!visitorName || !visitorType) {
      return res.status(400).json({
        success: false,
        message: "visitorName and visitorType are required.",
      });
    }

    let resolvedFlatId = req.user.flatId || null;
    if (req.user.role === "resident") {
      if (!resolvedFlatId) {
        return res.status(400).json({
          success: false,
          message:
            "Resident account must be linked to a flat to issue visitor passes.",
        });
      }
    } else if (req.user.role === "admin" && flatId) {
      if (!mongoose.Types.ObjectId.isValid(flatId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid flatId.",
        });
      }
      const targetFlat = await Flat.findById(flatId).select("_id");
      if (!targetFlat) {
        return res.status(404).json({
          success: false,
          message: "Selected flat was not found.",
        });
      }
      resolvedFlatId = targetFlat._id;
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
    const createdPass = await VisitorPass.create({
      flatId: resolvedFlatId,
      createdBy: req.user.id,
      visitorName: String(visitorName).trim(),
      visitorType,
      passCode,
      validFrom: fromDate,
      validUntil: untilDate,
      status: "Expected",
    });

    const pass = await VisitorPass.findById(createdPass._id)
      .populate("flatId", "block flatNumber")
      .populate("createdBy", "name role");

    const creator = await User.findById(req.user.id).select("name email");

    if (creator?.email) {
      emitMailEvent(MAIL_EVENTS.VISITOR_PASS_CREATED, {
        to: creator.email,
        name: creator.name,
        visitorName: pass.visitorName,
        visitorType: pass.visitorType,
        passCode: pass.passCode,
        flatNumber: pass.flatId?.flatNumber || "Society / Admin Office",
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
 * Residents see passes for their own flat; guards and admins see all passes
 * (with ?scope=mine allowing admins/staff to filter to passes they created).
 * Supports server-side pagination (?page, ?limit), ?scope=active|history|mine,
 * ?status, ?visitorType, ?flatId, ?dateFrom, ?dateTo, and ?search.
 */
export async function listVisitorPasses(req, res, next) {
  try {
    const baseMatch =
      req.user.role === "resident" && req.user.flatId
        ? { flatId: new mongoose.Types.ObjectId(req.user.flatId) }
        : req.user.role === "resident"
          ? { flatId: null, createdBy: new mongoose.Types.ObjectId(req.user.id) }
          : {};

    const { scope, search, status, visitorType, flatId, dateFrom, dateTo } =
      req.query;
    const { isPaginated, page, limit, skip } = parsePaginationQuery(req.query);

    if (status && !VISITOR_PASS_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status filter. Allowed: ${VISITOR_PASS_STATUSES.join(", ")}.`,
      });
    }
    if (visitorType && !VISITOR_TYPES.includes(visitorType)) {
      return res.status(400).json({
        success: false,
        message: `Invalid visitorType filter. Allowed: ${VISITOR_TYPES.join(", ")}.`,
      });
    }
    if (
      flatId &&
      flatId !== "society" &&
      !mongoose.Types.ObjectId.isValid(flatId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid flatId filter.",
      });
    }
    if (dateFrom && !/^\d{4}-\d{2}-\d{2}$/.test(String(dateFrom))) {
      return res.status(400).json({
        success: false,
        message: "dateFrom must be in YYYY-MM-DD format.",
      });
    }
    if (dateTo && !/^\d{4}-\d{2}-\d{2}$/.test(String(dateTo))) {
      return res.status(400).json({
        success: false,
        message: "dateTo must be in YYYY-MM-DD format.",
      });
    }

    const [activeVisitorsCount, totalPassesCount] = await Promise.all([
      VisitorPass.countDocuments({ ...baseMatch, status: "Checked In" }),
      VisitorPass.countDocuments(baseMatch),
    ]);

    const scopedMatch = { ...baseMatch };
    if (scope === "mine") {
      scopedMatch.createdBy = new mongoose.Types.ObjectId(req.user.id);
      if (status) {
        scopedMatch.status = status;
      }
    } else if (scope === "active") {
      scopedMatch.status = status
        ? status === "Checked In"
          ? "Checked In"
          : "__none__"
        : "Checked In";
    } else if (status) {
      scopedMatch.status = status;
    }

    if (visitorType) {
      scopedMatch.visitorType = visitorType;
    }

    if (req.user.role !== "resident" && flatId) {
      scopedMatch.flatId =
        flatId === "society" ? null : new mongoose.Types.ObjectId(flatId);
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
        $lookup: {
          from: "users",
          localField: "createdBy",
          foreignField: "_id",
          as: "creatorDoc",
          pipeline: [{ $project: { name: 1, role: 1 } }],
        },
      },
      {
        $addFields: {
          flatId: { $ifNull: [{ $arrayElemAt: ["$flatDoc", 0] }, null] },
          createdBy: { $ifNull: [{ $arrayElemAt: ["$creatorDoc", 0] }, null] },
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
      { $project: { flatDoc: 0, creatorDoc: 0 } },
    ];

    if (dateFrom || dateTo) {
      const range = {};
      if (dateFrom) {
        range.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
      }
      if (dateTo) {
        range.$lte = new Date(`${dateTo}T23:59:59.999Z`);
      }
      pipeline.push({ $match: { lastActivityAt: range } });
    }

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
            { "createdBy.name": regex },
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
          flatNumber: pass.flatId?.flatNumber || "Society / Admin Office",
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
          flatNumber: pass.flatId?.flatNumber || "Society / Admin Office",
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
