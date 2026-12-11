/**
 * Admin management controller for society Flats (single, bulk generator, CSV import)
 * and Members (resident/staff account creation, email activation invites, and deactivation).
 * Technicians and Guards remain unlinked to any flat (flatId: null).
 */
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { emitMailEvent, MAIL_EVENTS } from "../../../config/mailBus.js";
import {
  buildPaginationMeta,
  escapeRegex,
  parsePaginationQuery,
} from "../../../utils/pagination.js";
import Flat, { FLAT_OCCUPANCY_STATUSES } from "../models/Flat.js";
import User, {
  RESIDENCY_TYPES,
  STAFF_DEPARTMENTS,
  USER_ROLES,
} from "../models/User.js";

const BCRYPT_SALT_ROUNDS = 10;
const INVITE_EXPIRY_HOURS = 72;
const MAX_BULK_FLATS = 500;

function hashToken(rawToken) {
  return crypto
    .createHash("sha256")
    .update(String(rawToken).trim())
    .digest("hex");
}

function formatFlatLabel(flatDoc) {
  if (!flatDoc?.flatNumber) return "";
  return flatDoc.block
    ? `Block ${flatDoc.block} • Flat ${flatDoc.flatNumber}`
    : `Flat ${flatDoc.flatNumber}`;
}

async function resolveInvitingActor(userId) {
  const actor = await User.findById(userId).select("name role");
  return actor ? { name: actor.name, role: actor.role } : null;
}

/**
 * GET /api/auth/flats (admin or guard)
 * Lists flats sorted by block & flatNumber; supports server-side filtering
 * (`status`, `includeInactive`, `occupancyStatus`, `block`, `search`) and optional pagination.
 */
export async function listFlats(req, res, next) {
  try {
    const isAdmin = req.user.role === "admin";
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const includeInactive = isAdmin && req.query.includeInactive === "true";
    const { isPaginated, page, limit, skip } = parsePaginationQuery(req.query);

    const match = {};
    if (!isAdmin) {
      match.isActive = { $ne: false };
    } else if (status === "inactive") {
      match.isActive = false;
    } else if (status === "active") {
      match.isActive = { $ne: false };
    } else if (status !== "all" && !includeInactive) {
      match.isActive = { $ne: false };
    }

    if (req.query.occupancyStatus) {
      if (!FLAT_OCCUPANCY_STATUSES.includes(req.query.occupancyStatus)) {
        return res.status(400).json({
          success: false,
          message: `Invalid occupancyStatus. Allowed: ${FLAT_OCCUPANCY_STATUSES.join(", ")}.`,
        });
      }
      match.occupancyStatus = req.query.occupancyStatus;
    }

    if (req.query.block && typeof req.query.block === "string") {
      match.block = req.query.block.trim();
    }

    const pipeline = [{ $match: match }];

    if (isAdmin) {
      pipeline.push(
        {
          $lookup: {
            from: "users",
            localField: "ownerId",
            foreignField: "_id",
            as: "ownerDoc",
            pipeline: [
              { $project: { _id: 1, name: 1, email: 1, role: 1, isActive: 1 } },
            ],
          },
        },
        {
          $lookup: {
            from: "users",
            localField: "_id",
            foreignField: "flatId",
            as: "residents",
            pipeline: [
              { $sort: { name: 1 } },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  email: 1,
                  phone: 1,
                  role: 1,
                  residencyType: 1,
                  isActive: 1,
                  invitePending: 1,
                  flatId: 1,
                },
              },
            ],
          },
        },
        {
          $addFields: {
            ownerId: { $ifNull: [{ $arrayElemAt: ["$ownerDoc", 0] }, null] },
          },
        },
        {
          $project: {
            ownerDoc: 0,
          },
        }
      );
    } else {
      pipeline.push({
        $project: {
          _id: 1,
          block: 1,
          flatNumber: 1,
          ownerId: 1,
          ownerName: 1,
          occupancyStatus: 1,
          isActive: 1,
          createdAt: 1,
        },
      });
    }

    const trimmedSearch =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    if (trimmedSearch) {
      const regex = new RegExp(escapeRegex(trimmedSearch), "i");
      const searchClauses = [
        { block: regex },
        { flatNumber: regex },
        { ownerName: regex },
        { occupancyStatus: regex },
      ];
      if (isAdmin) {
        searchClauses.push(
          { "ownerId.name": regex },
          { "residents.name": regex },
          { "residents.email": regex }
        );
      }
      pipeline.push({ $match: { $or: searchClauses } });
    }

    pipeline.push({ $sort: { block: 1, flatNumber: 1 } });

    let flats = [];
    let pagination = null;

    if (isPaginated) {
      pipeline.push({
        $facet: {
          items: [{ $skip: skip }, { $limit: limit }],
          totalCount: [{ $count: "count" }],
        },
      });
      const [result] = await Flat.aggregate(pipeline);
      flats = result?.items || [];
      const totalItems = result?.totalCount?.[0]?.count || 0;
      pagination = buildPaginationMeta(totalItems, page, limit);
    } else {
      flats = await Flat.aggregate(pipeline);
    }

    let counts = undefined;
    if (isAdmin) {
      const totalCount = await Flat.countDocuments();
      counts = { totalCount };
    }

    return res.status(200).json({
      success: true,
      flats,
      ...(counts ? { counts } : {}),
      pagination,
    });
  } catch (err) {
    return next(err);
  }
}

async function resolveFlatMemberAccount(memberId, roleLabel) {
  if (!mongoose.Types.ObjectId.isValid(memberId)) {
    return { errorStatus: 400, errorMessage: `Invalid ${roleLabel}Id.` };
  }
  const account = await User.findById(memberId);
  if (!account) {
    return {
      errorStatus: 404,
      errorMessage: `Selected ${roleLabel} account was not found.`,
    };
  }
  return { account };
}

function resolveOccupantResidencyType({
  occupantId,
  ownerId,
  occupantSameAsOwner,
  occupancyStatus,
}) {
  if (
    occupantSameAsOwner ||
    (ownerId && occupantId && String(ownerId) === String(occupantId))
  ) {
    return "Owner";
  }
  if (occupancyStatus === "Owner Occupied") {
    return "Family";
  }
  return "Tenant";
}

function isSameUserAccount(firstUser, secondUser) {
  if (!firstUser || !secondUser) return false;
  if (firstUser._id && secondUser._id) {
    if (String(firstUser._id) === String(secondUser._id)) {
      return true;
    }
  }
  if (firstUser.email && secondUser.email) {
    return (
      String(firstUser.email).trim().toLowerCase() ===
      String(secondUser.email).trim().toLowerCase()
    );
  }
  return false;
}

function dispatchFlatAssignedMails({
  flat,
  ownerAccount,
  occupantAccount,
  issuedBy,
}) {
  if (!occupantAccount) return;

  const flatLabel = formatFlatLabel(flat);
  const sameAsOwner = isSameUserAccount(ownerAccount, occupantAccount);
  const ownerDisplayName = ownerAccount?.name || flat.ownerName || "";

  if (sameAsOwner) {
    if (ownerAccount?.isActive !== false && ownerAccount?.email) {
      emitMailEvent(MAIL_EVENTS.FLAT_OCCUPANT_ASSIGNED, {
        to: ownerAccount.email,
        name: ownerAccount.name,
        recipientKind: "owner_and_occupant",
        flatLabel,
        occupancyStatus: flat.occupancyStatus,
        ownerName: ownerDisplayName,
        occupantName: occupantAccount.name,
        issuedBy,
      });
    }
    return;
  }

  if (occupantAccount?.isActive !== false && occupantAccount?.email) {
    emitMailEvent(MAIL_EVENTS.FLAT_OCCUPANT_ASSIGNED, {
      to: occupantAccount.email,
      name: occupantAccount.name,
      recipientKind: "occupant",
      flatLabel,
      occupancyStatus: flat.occupancyStatus,
      ownerName: ownerDisplayName,
      occupantName: occupantAccount.name,
      issuedBy,
    });
  }

  if (ownerAccount?.isActive !== false && ownerAccount?.email) {
    emitMailEvent(MAIL_EVENTS.FLAT_OCCUPANT_ASSIGNED, {
      to: ownerAccount.email,
      name: ownerAccount.name,
      recipientKind: "owner",
      flatLabel,
      occupancyStatus: flat.occupancyStatus,
      ownerName: ownerDisplayName,
      occupantName: occupantAccount.name,
      issuedBy,
    });
  }
}

function dispatchFlatVacatedMails({
  flat,
  ownerAccount,
  vacatedOccupants = [],
  issuedBy,
}) {
  const flatLabel = formatFlatLabel(flat);
  const ownerDisplayName = ownerAccount?.name || flat.ownerName || "";
  const ownerAlreadyNotified = vacatedOccupants.some((occ) =>
    isSameUserAccount(occ, ownerAccount)
  );

  for (const occupant of vacatedOccupants) {
    if (occupant?.isActive === false || !occupant?.email) continue;
    const sameAsOwner = isSameUserAccount(occupant, ownerAccount);
    emitMailEvent(MAIL_EVENTS.FLAT_VACATED, {
      to: occupant.email,
      name: occupant.name,
      recipientKind: sameAsOwner ? "owner_and_occupant" : "occupant",
      flatLabel,
      ownerName: ownerDisplayName,
      previousOccupantName: occupant.name,
      issuedBy,
    });
  }

  if (
    !ownerAlreadyNotified &&
    ownerAccount?.isActive !== false &&
    ownerAccount?.email
  ) {
    const previousNames = vacatedOccupants
      .map((u) => u.name)
      .filter(Boolean)
      .join(", ");
    emitMailEvent(MAIL_EVENTS.FLAT_VACATED, {
      to: ownerAccount.email,
      name: ownerAccount.name,
      recipientKind: "owner",
      flatLabel,
      ownerName: ownerDisplayName,
      previousOccupantName: previousNames,
      issuedBy,
    });
  }
}

/**
 * POST /api/auth/flats (admin)
 * Creates a single society flat record (no sqFt required).
 */
export async function createFlat(req, res, next) {
  try {
    const {
      block,
      flatNumber,
      ownerId = null,
      ownerName = "",
      occupantId = null,
      occupancyStatus = "Vacant",
      occupantSameAsOwner = false,
    } = req.body;

    const cleanBlock = String(block || "").trim();
    const cleanFlatNumber = String(flatNumber || "").trim();
    if (!cleanBlock || !cleanFlatNumber) {
      return res.status(400).json({
        success: false,
        message: "block and flatNumber are required.",
      });
    }

    if (!FLAT_OCCUPANCY_STATUSES.includes(occupancyStatus)) {
      return res.status(400).json({
        success: false,
        message: `Invalid occupancyStatus. Allowed: ${FLAT_OCCUPANCY_STATUSES.join(", ")}.`,
      });
    }

    let resolvedOwner = null;
    let resolvedOwnerName = String(ownerName || "").trim();
    if (ownerId) {
      const ownerResult = await resolveFlatMemberAccount(ownerId, "owner");
      if (ownerResult.errorStatus) {
        return res.status(ownerResult.errorStatus).json({
          success: false,
          message: ownerResult.errorMessage,
        });
      }
      resolvedOwner = ownerResult.account;
      resolvedOwnerName = resolvedOwner.name;
    }

    const linkOwnerAsOccupant = Boolean(occupantSameAsOwner);
    if (linkOwnerAsOccupant && !resolvedOwner) {
      return res.status(400).json({
        success: false,
        message: "Select an owner before marking occupant same as owner.",
      });
    }

    let resolvedOccupant = null;
    if (linkOwnerAsOccupant) {
      resolvedOccupant = resolvedOwner;
    } else if (occupantId) {
      const occupantResult = await resolveFlatMemberAccount(
        occupantId,
        "occupant"
      );
      if (occupantResult.errorStatus) {
        return res.status(occupantResult.errorStatus).json({
          success: false,
          message: occupantResult.errorMessage,
        });
      }
      resolvedOccupant = occupantResult.account;
    }

    let finalOccupancyStatus = occupancyStatus;
    if (linkOwnerAsOccupant) {
      finalOccupancyStatus = "Owner Occupied";
    } else if (resolvedOccupant && occupancyStatus === "Vacant") {
      finalOccupancyStatus = "Tenant Occupied";
    }

    const flat = await Flat.create({
      block: cleanBlock,
      flatNumber: cleanFlatNumber,
      ownerId: resolvedOwner ? resolvedOwner._id : null,
      ownerName: resolvedOwnerName,
      occupancyStatus: finalOccupancyStatus,
      isActive: true,
    });

    if (resolvedOccupant) {
      resolvedOccupant.flatId = flat._id;
      resolvedOccupant.residencyType = resolveOccupantResidencyType({
        occupantId: resolvedOccupant._id,
        ownerId: flat.ownerId,
        occupantSameAsOwner: linkOwnerAsOccupant,
        occupancyStatus: flat.occupancyStatus,
      });
      await resolvedOccupant.save();

      const issuedBy = await resolveInvitingActor(req.user.id);
      dispatchFlatAssignedMails({
        flat,
        ownerAccount: resolvedOwner,
        occupantAccount: resolvedOccupant,
        issuedBy,
      });
    }

    return res.status(201).json({ success: true, flat });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A flat with this block and flat number already exists.",
      });
    }
    return next(err);
  }
}

/**
 * POST /api/auth/flats/bulk (admin)
 * Supports both floor/unit generation and parsed CSV/array batch import.
 * Uses $setOnInsert so existing flats remain untouched.
 */
export async function bulkCreateFlats(req, res, next) {
  try {
    let candidateFlats = [];

    if (Array.isArray(req.body?.flats)) {
      if (req.body.flats.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Provide at least one flat row to import.",
        });
      }
      if (req.body.flats.length > MAX_BULK_FLATS) {
        return res.status(400).json({
          success: false,
          message: `Cannot import more than ${MAX_BULK_FLATS} flats in one batch.`,
        });
      }

      for (let i = 0; i < req.body.flats.length; i += 1) {
        const row = req.body.flats[i] || {};
        const cleanBlock = String(row.block || "").trim();
        const cleanFlatNumber = String(row.flatNumber || "").trim();
        const status = row.occupancyStatus
          ? String(row.occupancyStatus).trim()
          : "Vacant";

        if (!cleanBlock || !cleanFlatNumber) {
          return res.status(400).json({
            success: false,
            message: `Row ${i + 1}: block and flatNumber are required.`,
          });
        }
        if (!FLAT_OCCUPANCY_STATUSES.includes(status)) {
          return res.status(400).json({
            success: false,
            message: `Row ${i + 1}: invalid occupancyStatus "${status}".`,
          });
        }

        candidateFlats.push({
          block: cleanBlock,
          flatNumber: cleanFlatNumber,
          ownerName: String(row.ownerName || "").trim(),
          occupancyStatus: status,
          isActive: true,
        });
      }
    } else {
      const {
        block,
        startFloor,
        endFloor,
        unitsPerFloor,
        occupancyStatus = "Vacant",
      } = req.body;

      const cleanBlock = String(block || "").trim();
      const firstFloor = Number(startFloor);
      const lastFloor = Number(endFloor);
      const units = Number(unitsPerFloor);

      if (!cleanBlock) {
        return res.status(400).json({
          success: false,
          message: "Block name is required.",
        });
      }
      if (
        !Number.isInteger(firstFloor) ||
        !Number.isInteger(lastFloor) ||
        firstFloor < 0 ||
        lastFloor < firstFloor ||
        lastFloor > 100
      ) {
        return res.status(400).json({
          success: false,
          message: "Provide valid integer floor range (0 to 100).",
        });
      }
      if (!Number.isInteger(units) || units < 1 || units > 50) {
        return res.status(400).json({
          success: false,
          message: "unitsPerFloor must be an integer between 1 and 50.",
        });
      }
      if (!FLAT_OCCUPANCY_STATUSES.includes(occupancyStatus)) {
        return res.status(400).json({
          success: false,
          message: `Invalid occupancyStatus. Allowed: ${FLAT_OCCUPANCY_STATUSES.join(", ")}.`,
        });
      }

      const totalCount = (lastFloor - firstFloor + 1) * units;
      if (totalCount > MAX_BULK_FLATS) {
        return res.status(400).json({
          success: false,
          message: `Batch exceeds maximum of ${MAX_BULK_FLATS} flats at once.`,
        });
      }

      for (let floor = firstFloor; floor <= lastFloor; floor += 1) {
        for (let unit = 1; unit <= units; unit += 1) {
          const unitSuffix = String(unit).padStart(2, "0");
          candidateFlats.push({
            block: cleanBlock,
            flatNumber: `${cleanBlock}-${floor}${unitSuffix}`,
            ownerName: "",
            occupancyStatus,
            isActive: true,
          });
        }
      }
    }

    // Deduplicate within the submitted batch on { block, flatNumber }.
    const uniqueMap = new Map();
    for (const item of candidateFlats) {
      const key = `${item.block.toLowerCase()}::${item.flatNumber.toLowerCase()}`;
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, item);
      }
    }
    const deduped = Array.from(uniqueMap.values());

    const operations = deduped.map((item) => ({
      updateOne: {
        filter: { block: item.block, flatNumber: item.flatNumber },
        update: { $setOnInsert: item },
        upsert: true,
      },
    }));

    const result = await Flat.bulkWrite(operations);
    const createdCount = result.upsertedCount || 0;
    const skippedCount = deduped.length - createdCount;

    return res.status(201).json({
      success: true,
      createdCount,
      skippedCount,
      totalProcessed: deduped.length,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/auth/flats/:id (admin)
 * Updates flat details, occupancyStatus, or active state.
 */
export async function updateFlat(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid flat ID.",
      });
    }

    const flat = await Flat.findById(id);
    if (!flat) {
      return res.status(404).json({
        success: false,
        message: "Flat not found.",
      });
    }

    const previousOccupancyStatus = flat.occupancyStatus;

    const {
      block,
      flatNumber,
      ownerId,
      ownerName,
      occupantId,
      occupancyStatus,
      isActive,
      occupantSameAsOwner,
    } = req.body;

    if (block !== undefined) {
      const cleanBlock = String(block).trim();
      if (!cleanBlock) {
        return res.status(400).json({
          success: false,
          message: "Block cannot be empty.",
        });
      }
      flat.block = cleanBlock;
    }

    if (flatNumber !== undefined) {
      const cleanNumber = String(flatNumber).trim();
      if (!cleanNumber) {
        return res.status(400).json({
          success: false,
          message: "Flat number cannot be empty.",
        });
      }
      flat.flatNumber = cleanNumber;
    }

    let resolvedOwner = null;
    if (ownerId !== undefined) {
      if (!ownerId) {
        flat.ownerId = null;
        flat.ownerName =
          ownerName !== undefined ? String(ownerName).trim() : "";
      } else {
        const ownerResult = await resolveFlatMemberAccount(ownerId, "owner");
        if (ownerResult.errorStatus) {
          return res.status(ownerResult.errorStatus).json({
            success: false,
            message: ownerResult.errorMessage,
          });
        }
        resolvedOwner = ownerResult.account;
        flat.ownerId = resolvedOwner._id;
        flat.ownerName = resolvedOwner.name;
      }
    } else if (ownerName !== undefined) {
      flat.ownerName = String(ownerName).trim();
    }

    if (occupancyStatus !== undefined) {
      if (!FLAT_OCCUPANCY_STATUSES.includes(occupancyStatus)) {
        return res.status(400).json({
          success: false,
          message: `Invalid occupancyStatus. Allowed: ${FLAT_OCCUPANCY_STATUSES.join(", ")}.`,
        });
      }
      flat.occupancyStatus = occupancyStatus;
    }

    if (isActive !== undefined) {
      flat.isActive = Boolean(isActive);
    }

    const markedVacant = occupancyStatus === "Vacant";
    const shouldSyncOccupant =
      markedVacant ||
      occupantSameAsOwner !== undefined ||
      occupantId !== undefined;
    let targetOccupant = null;

    if (!markedVacant && occupantSameAsOwner === true) {
      if (!flat.ownerId) {
        return res.status(400).json({
          success: false,
          message: "Select an owner before marking occupant same as owner.",
        });
      }
      targetOccupant =
        resolvedOwner || (await User.findById(flat.ownerId));
      if (!targetOccupant) {
        return res.status(404).json({
          success: false,
          message: "Selected owner account was not found.",
        });
      }
      flat.occupancyStatus = "Owner Occupied";
    } else if (!markedVacant && occupantId) {
      const occupantResult = await resolveFlatMemberAccount(
        occupantId,
        "occupant"
      );
      if (occupantResult.errorStatus) {
        return res.status(occupantResult.errorStatus).json({
          success: false,
          message: occupantResult.errorMessage,
        });
      }
      targetOccupant = occupantResult.account;
      if (flat.occupancyStatus === "Vacant") {
        flat.occupancyStatus = "Tenant Occupied";
      }
    }

    await flat.save();

    const ownerAccount =
      resolvedOwner ||
      (flat.ownerId
        ? await User.findById(flat.ownerId).select("_id name email isActive")
        : null);

    let previousOccupants = [];
    if (shouldSyncOccupant) {
      previousOccupants = await User.find({ flatId: flat._id })
        .select("_id name email isActive")
        .lean();

      if (targetOccupant) {
        await User.updateMany(
          { flatId: flat._id, _id: { $ne: targetOccupant._id } },
          { $set: { flatId: null, residencyType: "" } }
        );
        targetOccupant.flatId = flat._id;
        targetOccupant.residencyType = resolveOccupantResidencyType({
          occupantId: targetOccupant._id,
          ownerId: flat.ownerId,
          occupantSameAsOwner: occupantSameAsOwner === true,
          occupancyStatus: flat.occupancyStatus,
        });
        await targetOccupant.save();
      } else {
        await User.updateMany(
          { flatId: flat._id },
          { $set: { flatId: null, residencyType: "" } }
        );
      }

      const removedOccupants = previousOccupants.filter(
        (prev) =>
          !targetOccupant || String(prev._id) !== String(targetOccupant._id)
      );
      const newlyAssignedOccupant =
        Boolean(targetOccupant) &&
        !previousOccupants.some(
          (prev) => String(prev._id) === String(targetOccupant._id)
        );
      const vacatedToEmpty =
        (markedVacant && previousOccupancyStatus !== "Vacant") ||
        (!targetOccupant && previousOccupants.length > 0);

      if (vacatedToEmpty || newlyAssignedOccupant) {
        const issuedBy = await resolveInvitingActor(req.user.id);
        if (vacatedToEmpty) {
          dispatchFlatVacatedMails({
            flat,
            ownerAccount,
            vacatedOccupants: removedOccupants,
            issuedBy,
          });
        } else if (newlyAssignedOccupant) {
          const flatLabel = formatFlatLabel(flat);
          for (const prevOcc of removedOccupants) {
            if (
              prevOcc?.isActive !== false &&
              prevOcc?.email &&
              !isSameUserAccount(prevOcc, ownerAccount)
            ) {
              emitMailEvent(MAIL_EVENTS.FLAT_VACATED, {
                to: prevOcc.email,
                name: prevOcc.name,
                recipientKind: "occupant",
                flatLabel,
                ownerName: ownerAccount?.name || flat.ownerName || "",
                previousOccupantName: prevOcc.name,
                issuedBy,
              });
            }
          }
          dispatchFlatAssignedMails({
            flat,
            ownerAccount,
            occupantAccount: targetOccupant,
            issuedBy,
          });
        }
      }
    }

    return res.status(200).json({ success: true, flat });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Another flat already uses that block and flat number.",
      });
    }
    return next(err);
  }
}

/**
 * GET /api/auth/members (admin)
 * Lists residents and staff (technicians, guards, admins) with filtering & search.
 */
export async function listMembers(req, res, next) {
  try {
    const { role, status, search } = req.query;
    const { isPaginated, page, limit, skip } = parsePaginationQuery(req.query);

    if (role && !USER_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        message: `Invalid role filter. Allowed: ${USER_ROLES.join(", ")}.`,
      });
    }

    const match = {};
    if (role) {
      match.role = role;
    }
    if (status === "active") {
      match.isActive = { $ne: false };
      match.invitePending = { $ne: true };
    } else if (status === "invited") {
      match.isActive = { $ne: false };
      match.invitePending = true;
    } else if (status === "inactive") {
      match.isActive = false;
    }

    const pipeline = [
      { $match: match },
      {
        $lookup: {
          from: "flats",
          localField: "flatId",
          foreignField: "_id",
          as: "flatDoc",
          pipeline: [{ $project: { block: 1, flatNumber: 1, ownerName: 1 } }],
        },
      },
      {
        $addFields: {
          flatId: { $ifNull: [{ $arrayElemAt: ["$flatDoc", 0] }, null] },
        },
      },
      {
        $project: {
          flatDoc: 0,
          passwordHash: 0,
          resetPasswordTokenHash: 0,
          resetPasswordExpiresAt: 0,
        },
      },
    ];

    const trimmedSearch = typeof search === "string" ? search.trim() : "";
    if (trimmedSearch) {
      const regex = new RegExp(escapeRegex(trimmedSearch), "i");
      pipeline.push({
        $match: {
          $or: [
            { name: regex },
            { email: regex },
            { phone: regex },
            { role: regex },
            { department: regex },
            { "flatId.block": regex },
            { "flatId.flatNumber": regex },
          ],
        },
      });
    }

    pipeline.push({ $sort: { isActive: -1, createdAt: -1 } });

    const [totalCount, residentCount, staffCount, invitedCount] =
      await Promise.all([
        User.countDocuments(),
        User.countDocuments({ role: "resident", isActive: { $ne: false } }),
        User.countDocuments({
          role: { $in: ["technician", "guard"] },
          isActive: { $ne: false },
        }),
        User.countDocuments({ invitePending: true, isActive: { $ne: false } }),
      ]);

    let members = [];
    let pagination = null;

    if (isPaginated) {
      pipeline.push({
        $facet: {
          items: [{ $skip: skip }, { $limit: limit }],
          totalCount: [{ $count: "count" }],
        },
      });
      const [result] = await User.aggregate(pipeline);
      members = result?.items || [];
      const totalItems = result?.totalCount?.[0]?.count || 0;
      pagination = buildPaginationMeta(totalItems, page, limit);
    } else {
      members = await User.aggregate(pipeline);
    }

    return res.status(200).json({
      success: true,
      members,
      counts: { totalCount, residentCount, staffCount, invitedCount },
      pagination,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/members/invite (admin)
 * Creates a resident (flat-linked) or staff (technician/guard/admin, flatId: null) account
 * with an activation token and dispatches an invite email via the mail bus.
 */
export async function inviteMember(req, res, next) {
  try {
    const {
      name,
      email,
      phone = "",
      role = "resident",
      flatId = null,
      residencyType = "",
      department = "",
    } = req.body;

    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();

    if (!cleanName || !cleanEmail) {
      return res.status(400).json({
        success: false,
        message: "Name and email are required.",
      });
    }

    if (!USER_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        message: `Invalid role. Allowed: ${USER_ROLES.join(", ")}.`,
      });
    }

    const existing = await User.findOne({ email: cleanEmail });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    let resolvedFlat = null;
    let resolvedResidencyType = "";
    let resolvedDepartment = "";

    if (role === "resident") {
      if (flatId) {
        if (!mongoose.Types.ObjectId.isValid(flatId)) {
          return res.status(400).json({
            success: false,
            message: "Invalid flatId.",
          });
        }
        resolvedFlat = await Flat.findById(flatId);
        if (!resolvedFlat || resolvedFlat.isActive === false) {
          return res.status(404).json({
            success: false,
            message: "Selected active flat was not found.",
          });
        }
        if (residencyType && !RESIDENCY_TYPES.includes(residencyType)) {
          return res.status(400).json({
            success: false,
            message: `Invalid residencyType. Allowed: ${RESIDENCY_TYPES.join(", ")}.`,
          });
        }
        resolvedResidencyType = residencyType || "Owner";
      }
    } else {
      if (flatId) {
        if (!mongoose.Types.ObjectId.isValid(flatId)) {
          return res.status(400).json({
            success: false,
            message: "Invalid flatId.",
          });
        }
        resolvedFlat = await Flat.findById(flatId);
        if (!resolvedFlat || resolvedFlat.isActive === false) {
          return res.status(404).json({
            success: false,
            message: "Selected active flat was not found.",
          });
        }
        if (residencyType && !RESIDENCY_TYPES.includes(residencyType)) {
          return res.status(400).json({
            success: false,
            message: `Invalid residencyType. Allowed: ${RESIDENCY_TYPES.join(", ")}.`,
          });
        }
        resolvedResidencyType = residencyType || "";
      }
      if (department && !STAFF_DEPARTMENTS.includes(department)) {
        return res.status(400).json({
          success: false,
          message: `Invalid department. Allowed: ${STAFF_DEPARTMENTS.join(", ")}.`,
        });
      }
      resolvedDepartment = department || "";
    }

    // Generate an unusable random password hash until the user completes email activation.
    const placeholderSecret = crypto.randomBytes(32).toString("hex");
    const passwordHash = await bcrypt.hash(placeholderSecret, BCRYPT_SALT_ROUNDS);
    const rawInviteToken = crypto.randomBytes(32).toString("hex");

    const user = await User.create({
      name: cleanName,
      email: cleanEmail,
      phone: String(phone || "").trim(),
      passwordHash,
      role,
      flatId: resolvedFlat ? resolvedFlat._id : null,
      residencyType: resolvedResidencyType,
      department: resolvedDepartment,
      isActive: true,
      invitePending: true,
      resetPasswordTokenHash: hashToken(rawInviteToken),
      resetPasswordExpiresAt: new Date(
        Date.now() + INVITE_EXPIRY_HOURS * 60 * 60 * 1000
      ),
    });

    if (resolvedFlat && role === "resident") {
      let flatDirty = false;
      if (resolvedFlat.occupancyStatus === "Vacant") {
        resolvedFlat.occupancyStatus =
          resolvedResidencyType === "Tenant"
            ? "Tenant Occupied"
            : "Owner Occupied";
        flatDirty = true;
      }
      if (!resolvedFlat.ownerName && resolvedResidencyType !== "Tenant") {
        resolvedFlat.ownerName = cleanName;
        flatDirty = true;
      }
      if (flatDirty) {
        await resolvedFlat.save();
      }
    }

    const issuedBy = await resolveInvitingActor(req.user.id);
    emitMailEvent(MAIL_EVENTS.USER_INVITED, {
      to: user.email,
      name: user.name,
      role: user.role,
      flatLabel: formatFlatLabel(resolvedFlat),
      rawToken: rawInviteToken,
      expiryHours: INVITE_EXPIRY_HOURS,
      issuedBy,
    });

    const populatedMember = await User.findById(user._id)
      .select("-passwordHash -resetPasswordTokenHash -resetPasswordExpiresAt")
      .populate("flatId", "block flatNumber ownerName");

    return res.status(201).json({
      success: true,
      message: `Invite sent to ${user.email}.`,
      member: populatedMember,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/members/:id/resend-invite (admin)
 * Issues a fresh 72-hour activation link for an active invited user.
 */
export async function resendMemberInvite(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid member ID.",
      });
    }

    const user = await User.findById(id).populate(
      "flatId",
      "block flatNumber ownerName"
    );
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Member not found.",
      });
    }
    if (user.isActive === false) {
      return res.status(400).json({
        success: false,
        message: "Activate the account before resending an invite.",
      });
    }

    const rawInviteToken = crypto.randomBytes(32).toString("hex");
    user.invitePending = true;
    user.resetPasswordTokenHash = hashToken(rawInviteToken);
    user.resetPasswordExpiresAt = new Date(
      Date.now() + INVITE_EXPIRY_HOURS * 60 * 60 * 1000
    );
    await user.save();

    const issuedBy = await resolveInvitingActor(req.user.id);
    emitMailEvent(MAIL_EVENTS.USER_INVITED, {
      to: user.email,
      name: user.name,
      role: user.role,
      flatLabel: formatFlatLabel(user.flatId),
      rawToken: rawInviteToken,
      expiryHours: INVITE_EXPIRY_HOURS,
      issuedBy,
    });

    return res.status(200).json({
      success: true,
      message: `Fresh invite link sent to ${user.email}.`,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/auth/members/:id (admin)
 * Updates member profile details (including role & email), flat linkage
 * (required for residents, cleared for staff), or active/deactivated status.
 */
export async function updateMember(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid member ID.",
      });
    }

    const member = await User.findById(id);
    if (!member) {
      return res.status(404).json({
        success: false,
        message: "Member not found.",
      });
    }

    const {
      name,
      email,
      phone,
      role,
      flatId,
      residencyType,
      department,
      isActive,
    } = req.body;

    const wasActive = member.isActive !== false;

    if (isActive !== undefined) {
      const nextActive = Boolean(isActive);
      if (!nextActive && member._id.toString() === req.user.id) {
        return res.status(400).json({
          success: false,
          message: "You cannot deactivate your own admin account.",
        });
      }
      member.isActive = nextActive;
    }

    if (role !== undefined) {
      if (!USER_ROLES.includes(role)) {
        return res.status(400).json({
          success: false,
          message: `Invalid role. Allowed: ${USER_ROLES.join(", ")}.`,
        });
      }
      if (role !== member.role && member._id.toString() === req.user.id) {
        return res.status(400).json({
          success: false,
          message: "You cannot change your own admin role.",
        });
      }
      member.role = role;
    }

    if (email !== undefined) {
      const cleanEmail = String(email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid email address.",
        });
      }
      if (cleanEmail !== member.email) {
        const duplicateEmail = await User.exists({
          email: cleanEmail,
          _id: { $ne: member._id },
        });
        if (duplicateEmail) {
          return res.status(409).json({
            success: false,
            message: "Another account already uses this email address.",
          });
        }
        member.email = cleanEmail;
      }
    }

    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (!cleanName) {
        return res.status(400).json({
          success: false,
          message: "Name cannot be empty.",
        });
      }
      member.name = cleanName;
    }

    if (phone !== undefined) {
      member.phone = String(phone).trim().slice(0, 20);
    }

    if (flatId !== undefined) {
      if (!flatId) {
        member.flatId = null;
        member.residencyType = "";
      } else {
        if (!mongoose.Types.ObjectId.isValid(flatId)) {
          return res.status(400).json({
            success: false,
            message: "Invalid flatId.",
          });
        }
        const targetFlat = await Flat.findById(flatId);
        if (!targetFlat || targetFlat.isActive === false) {
          return res.status(404).json({
            success: false,
            message: "Selected active flat was not found.",
          });
        }
        member.flatId = targetFlat._id;

        if (targetFlat.occupancyStatus === "Vacant") {
          targetFlat.occupancyStatus =
            residencyType === "Tenant" ? "Tenant Occupied" : "Owner Occupied";
          if (!targetFlat.ownerName && residencyType !== "Tenant") {
            targetFlat.ownerName = member.name;
          }
          await targetFlat.save();
        }
      }
    }

    if (residencyType !== undefined) {
      if (residencyType && !RESIDENCY_TYPES.includes(residencyType)) {
        return res.status(400).json({
          success: false,
          message: `Invalid residencyType. Allowed: ${RESIDENCY_TYPES.join(", ")}.`,
        });
      }
      member.residencyType = member.flatId ? residencyType : "";
    } else if (flatId && member.flatId && !member.residencyType) {
      member.residencyType = "Owner";
    }

    if (member.role === "resident") {
      member.department = "";
    } else if (department !== undefined) {
      if (department && !STAFF_DEPARTMENTS.includes(department)) {
        return res.status(400).json({
          success: false,
          message: `Invalid department. Allowed: ${STAFF_DEPARTMENTS.join(", ")}.`,
        });
      }
      member.department = department || "";
    }

    await member.save();

    const justDeactivated = wasActive && member.isActive === false;
    if (justDeactivated && member.email) {
      const issuedBy = await resolveInvitingActor(req.user.id);
      emitMailEvent(MAIL_EVENTS.USER_DEACTIVATED, {
        to: member.email,
        name: member.name,
        role: member.role,
        issuedBy,
      });
    }

    const updated = await User.findById(member._id)
      .select("-passwordHash -resetPasswordTokenHash -resetPasswordExpiresAt")
      .populate("flatId", "block flatNumber ownerName");

    return res.status(200).json({ success: true, member: updated });
  } catch (err) {
    return next(err);
  }
}
