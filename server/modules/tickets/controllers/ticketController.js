/**
 * Maintenance ticket controller enforcing role-scoped queries, image uploads,
 * and the strict workflow state machine:
 *   Open -> Assigned (admin) -> In Progress (technician/admin)
 *     -> Resolved (technician/admin) -> Verified (resident own flat)
 */
import mongoose from "mongoose";
import { emitMailEvent, MAIL_EVENTS } from "../../../config/mailBus.js";
import {
  buildPaginationMeta,
  escapeRegex,
  parsePaginationQuery,
} from "../../../utils/pagination.js";
import Flat from "../../auth/models/Flat.js";
import User from "../../auth/models/User.js";
import Ticket, {
  TICKET_CATEGORIES,
  TICKET_STATUSES,
} from "../models/Ticket.js";

/**
 * Resolves the single responsible admin for a ticket: prefers the admin who
 * assigned the technician (ticket.assignedBy), falling back to the primary admin
 * only when no assigning admin is recorded yet.
 */
async function resolveResponsibleAdmin(assignedBy) {
  if (assignedBy?._id && assignedBy?.email) {
    return assignedBy;
  }
  if (assignedBy) {
    const admin = await User.findById(assignedBy).select("name email role");
    if (admin?.email) return admin;
  }
  return User.findOne({ role: "admin" })
    .sort({ createdAt: 1 })
    .select("name email role");
}

function tryEmitMail(eventName, payload) {
  if (!payload?.to) return;
  try {
    emitMailEvent(eventName, payload);
  } catch (err) {
    console.error(`[Tickets] Failed to emit "${eventName}":`, err.message);
  }
}

/**
 * GET /api/tickets
 * Scopes ticket visibility by role: residents see their flat's tickets,
 * technicians see tickets assigned to them, and admins see all tickets.
 * Supports server-side pagination (?page, ?limit), ?scope=queue|history, and ?search.
 */
export async function listTickets(req, res, next) {
  try {
    const baseMatch = {};
    if (req.user.role === "resident") {
      if (!req.user.flatId) {
        return res.status(400).json({
          success: false,
          message: "Resident account is not linked to a flat.",
        });
      }
      baseMatch.flatId = new mongoose.Types.ObjectId(req.user.flatId);
    } else if (req.user.role === "technician") {
      baseMatch.assignedTo = new mongoose.Types.ObjectId(req.user.id);
    }

    const { scope, search, status, category, dateFrom, dateTo } = req.query;
    const { isPaginated, page, limit, skip } = parsePaginationQuery(req.query);

    if (status && !TICKET_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status filter. Allowed: ${TICKET_STATUSES.join(", ")}.`,
      });
    }
    if (category && !TICKET_CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: `Invalid category filter. Allowed: ${TICKET_CATEGORIES.join(", ")}.`,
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

    // Role-scoped counts remain accurate even when only one paginated slice is returned.
    const [activeCount, completedCount, openCount, unverifiedCount] =
      await Promise.all([
        Ticket.countDocuments({
          ...baseMatch,
          status: { $in: ["Assigned", "In Progress"] },
        }),
        Ticket.countDocuments({
          ...baseMatch,
          status: { $in: ["Resolved", "Verified"] },
        }),
        Ticket.countDocuments({ ...baseMatch, status: "Open" }),
        Ticket.countDocuments({ ...baseMatch, status: { $ne: "Verified" } }),
      ]);

    const scopedMatch = { ...baseMatch };
    if (scope === "queue") {
      const allowed = ["Assigned", "In Progress"];
      scopedMatch.status = status
        ? allowed.includes(status)
          ? status
          : "__none__"
        : { $in: allowed };
    } else if (scope === "history") {
      const allowed = ["Resolved", "Verified"];
      scopedMatch.status = status
        ? allowed.includes(status)
          ? status
          : "__none__"
        : { $in: allowed };
    } else if (status) {
      scopedMatch.status = status;
    }

    if (category) {
      scopedMatch.category = category;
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
          as: "createdByDoc",
          pipeline: [{ $project: { name: 1, email: 1 } }],
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "assignedTo",
          foreignField: "_id",
          as: "assignedToDoc",
          pipeline: [{ $project: { name: 1, email: 1 } }],
        },
      },
      {
        $addFields: {
          flatId: { $ifNull: [{ $arrayElemAt: ["$flatDoc", 0] }, null] },
          createdBy: {
            $ifNull: [{ $arrayElemAt: ["$createdByDoc", 0] }, null],
          },
          assignedTo: {
            $ifNull: [{ $arrayElemAt: ["$assignedToDoc", 0] }, null],
          },
          idString: { $toString: "$_id" },
          lastActivityAt: {
            $max: [
              "$updatedAt",
              "$createdAt",
              { $ifNull: [{ $max: "$timeline.timestamp" }, "$createdAt"] },
            ],
          },
        },
      },
      { $project: { flatDoc: 0, createdByDoc: 0, assignedToDoc: 0 } },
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
      const textRegex = new RegExp(escapeRegex(trimmedSearch), "i");
      const idToken = trimmedSearch.replace(/^#/, "");
      const idRegex = idToken ? new RegExp(escapeRegex(idToken), "i") : textRegex;
      pipeline.push({
        $match: {
          $or: [
            { idString: idRegex },
            { title: textRegex },
            { description: textRegex },
            { category: textRegex },
            { status: textRegex },
            { "flatId.block": textRegex },
            { "flatId.flatNumber": textRegex },
            { "createdBy.name": textRegex },
          ],
        },
      });
    }

    pipeline.push({ $sort: { lastActivityAt: -1, createdAt: -1 } });
    pipeline.push({ $project: { idString: 0, lastActivityAt: 0 } });

    let tickets = [];
    let pagination = null;

    if (isPaginated) {
      pipeline.push({
        $facet: {
          items: [{ $skip: skip }, { $limit: limit }],
          totalCount: [{ $count: "count" }],
        },
      });
      const [result] = await Ticket.aggregate(pipeline);
      tickets = result?.items || [];
      const totalItems = result?.totalCount?.[0]?.count || 0;
      pagination = buildPaginationMeta(totalItems, page, limit);
    } else {
      tickets = await Ticket.aggregate(pipeline);
    }

    return res.status(200).json({
      success: true,
      tickets,
      counts: { activeCount, completedCount, openCount, unverifiedCount },
      pagination,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/tickets (resident or admin)
 * - Residents create flat-linked tickets starting in "Open" state.
 * - Admins can create society-wide (flatId: null) or flat-specific tickets and
 *   optionally assign a technician immediately upon creation.
 */
export async function createTicket(req, res, next) {
  try {
    const isAdmin = req.user.role === "admin";
    if (!isAdmin && !req.user.flatId) {
      return res.status(400).json({
        success: false,
        message: "Resident account must be linked to a flat to raise tickets.",
      });
    }

    const { category, title, description, flatId: bodyFlatId, technicianId } =
      req.body;
    if (!category || !title || !description) {
      return res.status(400).json({
        success: false,
        message: "category, title, and description are required.",
      });
    }

    let resolvedFlatId = isAdmin ? null : req.user.flatId;
    let resolvedFlatDoc = null;
    if (isAdmin && bodyFlatId) {
      if (!mongoose.Types.ObjectId.isValid(String(bodyFlatId))) {
        return res.status(400).json({
          success: false,
          message: "Invalid flatId provided.",
        });
      }
      resolvedFlatDoc = await Flat.findById(bodyFlatId).select("flatNumber");
      if (!resolvedFlatDoc) {
        return res.status(404).json({
          success: false,
          message: "Selected flat not found.",
        });
      }
      resolvedFlatId = resolvedFlatDoc._id;
    }

    let assignedTechnician = null;
    if (isAdmin && technicianId) {
      assignedTechnician = await User.findOne({
        _id: technicianId,
        role: "technician",
      }).select("name email phone role");
      if (!assignedTechnician) {
        return res.status(404).json({
          success: false,
          message: "Technician account not found.",
        });
      }
    }

    const issueImageUrl = req.file ? `/uploads/${req.file.filename}` : "";
    const now = new Date();
    const initialTimeline = [
      {
        status: "Open",
        updatedBy: req.user.id,
        note: isAdmin
          ? "Society maintenance ticket raised by admin"
          : "Ticket raised by resident",
        timestamp: now,
      },
    ];

    if (assignedTechnician) {
      initialTimeline.push({
        status: "Assigned",
        updatedBy: req.user.id,
        note: `Assigned to ${assignedTechnician.name}`,
        timestamp: now,
      });
    }

    const ticket = await Ticket.create({
      flatId: resolvedFlatId,
      createdBy: req.user.id,
      assignedTo: assignedTechnician ? assignedTechnician._id : null,
      assignedBy: assignedTechnician ? req.user.id : null,
      category,
      title: String(title).trim(),
      description: String(description).trim(),
      issueImageUrl,
      status: assignedTechnician ? "Assigned" : "Open",
      timeline: initialTimeline,
    });

    if (isAdmin) {
      const [adminActor, flatResident] = await Promise.all([
        User.findById(req.user.id).select("name email role"),
        resolvedFlatId
          ? User.findOne({
              flatId: resolvedFlatId,
              role: "resident",
              email: { $exists: true, $ne: "" },
            }).select("name email")
          : Promise.resolve(null),
      ]);

      const flatLabel = resolvedFlatDoc?.flatNumber || "Society / Common Area";
      const issuedBy = adminActor
        ? {
            name: adminActor.name,
            email: adminActor.email,
            role: adminActor.role,
          }
        : null;

      if (assignedTechnician?.email) {
        tryEmitMail(MAIL_EVENTS.TICKET_ASSIGNED_WORKER, {
          to: assignedTechnician.email,
          name: assignedTechnician.name,
          ticketId: ticket._id,
          title: ticket.title,
          category: ticket.category,
          flatNumber: flatLabel,
          description: ticket.description,
          residentName: flatResident?.name || adminActor?.name || "Admin",
          residentEmail: flatResident?.email || adminActor?.email || "",
          note: `Assigned to ${assignedTechnician.name}`,
          issuedBy,
        });
      }

      if (assignedTechnician && flatResident?.email) {
        tryEmitMail(MAIL_EVENTS.TICKET_ASSIGNED_RESIDENT, {
          to: flatResident.email,
          name: flatResident.name,
          ticketId: ticket._id,
          title: ticket.title,
          category: ticket.category,
          flatNumber: flatLabel,
          workerName: assignedTechnician.name,
          workerPhone: assignedTechnician.phone || "",
          workerEmail: assignedTechnician.email,
          note: `Assigned to ${assignedTechnician.name}`,
          issuedBy,
        });
      }

      return res.status(201).json({ success: true, ticket });
    }

    const [resident, primaryAdmin] = await Promise.all([
      User.findById(req.user.id)
        .select("name email")
        .populate("flatId", "flatNumber"),
      resolveResponsibleAdmin(null),
    ]);

    const basePayload = {
      ticketId: ticket._id,
      title: ticket.title,
      category: ticket.category,
      flatNumber: resident?.flatId?.flatNumber || "",
      description: ticket.description,
    };

    if (resident?.email) {
      tryEmitMail(MAIL_EVENTS.TICKET_CREATED_RESIDENT, {
        to: resident.email,
        name: resident.name,
        ...basePayload,
      });
    }

    if (primaryAdmin?.email) {
      tryEmitMail(MAIL_EVENTS.TICKET_CREATED_ADMIN, {
        to: primaryAdmin.email,
        name: primaryAdmin.name,
        residentName: resident?.name,
        residentEmail: resident?.email,
        issuedBy: resident?.email
          ? { name: resident.name, email: resident.email, role: "resident" }
          : null,
        ...basePayload,
      });
    }

    return res.status(201).json({ success: true, ticket });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/tickets/:id/assign (admin only)
 * Assigns a technician to an Open (or re-assigned) ticket and logs the timeline entry.
 */
export async function assignTicket(req, res, next) {
  try {
    const { technicianId, note } = req.body;
    if (!technicianId) {
      return res.status(400).json({
        success: false,
        message: "technicianId is required.",
      });
    }

    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found.",
      });
    }

    if (!["Open", "Assigned"].includes(ticket.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot assign a ticket that is already "${ticket.status}".`,
      });
    }

    const technician = await User.findOne({
      _id: technicianId,
      role: "technician",
    }).select("name email phone role");
    if (!technician) {
      return res.status(404).json({
        success: false,
        message: "Technician account not found.",
      });
    }

    const assignNote = note
      ? String(note).trim()
      : `Assigned to ${technician.name}`;

    ticket.assignedTo = technician._id;
    ticket.assignedBy = req.user.id;
    ticket.status = "Assigned";
    ticket.timeline.push({
      status: "Assigned",
      updatedBy: req.user.id,
      note: assignNote,
      timestamp: new Date(),
    });

    await ticket.save();

    const [adminActor, populatedTicket] = await Promise.all([
      User.findById(req.user.id).select("name email role"),
      Ticket.findById(ticket._id)
        .populate("flatId", "flatNumber")
        .populate("createdBy", "name email"),
    ]);

    const issuedBy = adminActor
      ? {
          name: adminActor.name,
          email: adminActor.email,
          role: adminActor.role,
        }
      : null;
    const flatNumber = populatedTicket?.flatId?.flatNumber || "";
    const resident = populatedTicket?.createdBy;

    if (technician.email) {
      tryEmitMail(MAIL_EVENTS.TICKET_ASSIGNED_WORKER, {
        to: technician.email,
        name: technician.name,
        ticketId: ticket._id,
        title: ticket.title,
        category: ticket.category,
        flatNumber,
        description: ticket.description,
        residentName: resident?.name,
        residentEmail: resident?.email,
        note: assignNote,
        issuedBy,
      });
    }

    if (resident?.email) {
      tryEmitMail(MAIL_EVENTS.TICKET_ASSIGNED_RESIDENT, {
        to: resident.email,
        name: resident.name,
        ticketId: ticket._id,
        title: ticket.title,
        category: ticket.category,
        flatNumber,
        workerName: technician.name,
        workerPhone: technician.phone || "",
        workerEmail: technician.email,
        note: assignNote,
        issuedBy,
      });
    }

    return res.status(200).json({ success: true, ticket });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/tickets/:id/status
 * Enforces allowed transitions and role permissions:
 *   - technician / admin: "Assigned" -> "In Progress", "In Progress" -> "Resolved"
 *   - resident (own flat): "Resolved" -> "Verified"
 */
export async function updateTicketStatus(req, res, next) {
  try {
    const { status: nextStatus, note } = req.body;
    if (!nextStatus || !TICKET_STATUSES.includes(nextStatus)) {
      return res.status(400).json({
        success: false,
        message: `Valid status is required (${TICKET_STATUSES.join(", ")}).`,
      });
    }

    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found.",
      });
    }

    const { role, id: userId, flatId } = req.user;
    const currentStatus = ticket.status;

    if (nextStatus === "In Progress" || nextStatus === "Resolved") {
      if (!["technician", "admin"].includes(role)) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: only technicians or admins can update repair progress.",
        });
      }

      if (
        role === "technician" &&
        String(ticket.assignedTo) !== String(userId)
      ) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: ticket is not assigned to you.",
        });
      }

      const expectedCurrent =
        nextStatus === "In Progress" ? "Assigned" : "In Progress";
      if (currentStatus !== expectedCurrent) {
        return res.status(400).json({
          success: false,
          message: `Invalid transition: "${currentStatus}" cannot move directly to "${nextStatus}".`,
        });
      }

      if (nextStatus === "Resolved" && req.file) {
        ticket.resolvedImageUrl = `/uploads/${req.file.filename}`;
      }
    } else if (nextStatus === "Verified") {
      const isSocietyTicket = !ticket.flatId;
      if (isSocietyTicket) {
        if (!["admin", "resident"].includes(role)) {
          return res.status(403).json({
            success: false,
            message:
              "Forbidden: only an admin can verify society-wide maintenance tickets.",
          });
        }
      } else {
        if (role !== "resident") {
          return res.status(403).json({
            success: false,
            message: "Forbidden: only the flat resident can verify a resolved fix.",
          });
        }

        if (String(ticket.flatId) !== String(flatId)) {
          return res.status(403).json({
            success: false,
            message: "Forbidden: you can only verify tickets for your own flat.",
          });
        }
      }

      if (currentStatus !== "Resolved") {
        return res.status(400).json({
          success: false,
          message: `Invalid transition: only "Resolved" tickets can be verified (current: "${currentStatus}").`,
        });
      }
    } else {
      return res.status(400).json({
        success: false,
        message: `Use dedicated endpoints for transitioning to "${nextStatus}".`,
      });
    }

    const statusNote = note
      ? String(note).trim()
      : `Status updated to ${nextStatus}`;

    ticket.status = nextStatus;
    ticket.timeline.push({
      status: nextStatus,
      updatedBy: userId,
      note: statusNote,
      timestamp: new Date(),
    });

    await ticket.save();

    const [populatedTicket, actor, responsibleAdmin] = await Promise.all([
      Ticket.findById(ticket._id)
        .populate("flatId", "flatNumber")
        .populate("createdBy", "name email")
        .populate("assignedTo", "name email phone"),
      User.findById(userId).select("name email role"),
      resolveResponsibleAdmin(ticket.assignedBy),
    ]);

    const flatNumber = populatedTicket?.flatId?.flatNumber || "";
    const resident = populatedTicket?.createdBy;
    const worker = populatedTicket?.assignedTo;
    const actorInfo = actor
      ? { name: actor.name, email: actor.email, role: actor.role }
      : null;

    if (nextStatus === "In Progress") {
      const payload = {
        ticketId: ticket._id,
        title: ticket.title,
        category: ticket.category,
        flatNumber,
        workerName: worker?.name || actor?.name || "Technician",
        note: statusNote,
        updatedBy: actorInfo,
      };
      if (resident?.email) {
        tryEmitMail(MAIL_EVENTS.TICKET_IN_PROGRESS, {
          to: resident.email,
          name: resident.name,
          ...payload,
        });
      }
      if (responsibleAdmin?.email) {
        tryEmitMail(MAIL_EVENTS.TICKET_IN_PROGRESS, {
          to: responsibleAdmin.email,
          name: responsibleAdmin.name,
          ...payload,
        });
      }
    } else if (nextStatus === "Resolved") {
      const payload = {
        ticketId: ticket._id,
        title: ticket.title,
        category: ticket.category,
        flatNumber,
        workerName: worker?.name || actor?.name || "Technician",
        note: statusNote,
        updatedBy: actorInfo,
      };
      if (resident?.email) {
        tryEmitMail(MAIL_EVENTS.TICKET_RESOLVED, {
          to: resident.email,
          name: resident.name,
          isResidentRecipient: true,
          ...payload,
        });
      }
      if (responsibleAdmin?.email) {
        tryEmitMail(MAIL_EVENTS.TICKET_RESOLVED, {
          to: responsibleAdmin.email,
          name: responsibleAdmin.name,
          isResidentRecipient: false,
          ...payload,
        });
      }
    } else if (nextStatus === "Verified") {
      const payload = {
        ticketId: ticket._id,
        title: ticket.title,
        category: ticket.category,
        flatNumber,
        residentName: resident?.name || actor?.name || "Resident",
        note: statusNote,
        updatedBy: actorInfo,
      };
      if (responsibleAdmin?.email) {
        tryEmitMail(MAIL_EVENTS.TICKET_VERIFIED, {
          to: responsibleAdmin.email,
          name: responsibleAdmin.name,
          ...payload,
        });
      }
      if (worker?.email) {
        tryEmitMail(MAIL_EVENTS.TICKET_VERIFIED, {
          to: worker.email,
          name: worker.name,
          ...payload,
        });
      }
    }

    return res.status(200).json({ success: true, ticket });
  } catch (err) {
    return next(err);
  }
}
