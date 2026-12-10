/**
 * Maintenance ticket controller enforcing role-scoped queries, image uploads,
 * and the strict workflow state machine:
 *   Open -> Assigned (admin) -> In Progress (technician/admin)
 *     -> Resolved (technician/admin) -> Verified (resident own flat)
 */
import User from "../../auth/models/User.js";
import Ticket, { TICKET_STATUSES } from "../models/Ticket.js";

/**
 * GET /api/tickets
 * Scopes ticket visibility by role: residents see their flat's tickets,
 * technicians see tickets assigned to them, and admins see all tickets.
 */
export async function listTickets(req, res, next) {
  try {
    let filter = {};
    if (req.user.role === "resident") {
      if (!req.user.flatId) {
        return res.status(400).json({
          success: false,
          message: "Resident account is not linked to a flat.",
        });
      }
      filter = { flatId: req.user.flatId };
    } else if (req.user.role === "technician") {
      filter = { assignedTo: req.user.id };
    }

    const tickets = await Ticket.find(filter)
      .populate("flatId", "block flatNumber")
      .populate("createdBy", "name email")
      .populate("assignedTo", "name email")
      .sort({ updatedAt: -1, createdAt: -1 });

    // Order by most recent activity (updatedAt, latest timeline event, or createdAt) descending.
    const latestTicketActivityMs = (ticket) => {
      const timelineTimes = Array.isArray(ticket.timeline)
        ? ticket.timeline.map((entry) => new Date(entry.timestamp || 0).getTime())
        : [];
      return Math.max(
        new Date(ticket.updatedAt || 0).getTime(),
        new Date(ticket.createdAt || 0).getTime(),
        ...timelineTimes
      );
    };
    tickets.sort((a, b) => latestTicketActivityMs(b) - latestTicketActivityMs(a));

    return res.status(200).json({ success: true, tickets });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/tickets (resident only)
 * Creates an Open maintenance ticket with an initial timeline entry and optional issueImage.
 */
export async function createTicket(req, res, next) {
  try {
    if (!req.user.flatId) {
      return res.status(400).json({
        success: false,
        message: "Resident account must be linked to a flat to raise tickets.",
      });
    }

    const { category, title, description } = req.body;
    if (!category || !title || !description) {
      return res.status(400).json({
        success: false,
        message: "category, title, and description are required.",
      });
    }

    const issueImageUrl = req.file ? `/uploads/${req.file.filename}` : "";

    const ticket = await Ticket.create({
      flatId: req.user.flatId,
      createdBy: req.user.id,
      category,
      title: String(title).trim(),
      description: String(description).trim(),
      issueImageUrl,
      status: "Open",
      timeline: [
        {
          status: "Open",
          updatedBy: req.user.id,
          note: "Ticket raised by resident",
          timestamp: new Date(),
        },
      ],
    });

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
    });
    if (!technician) {
      return res.status(404).json({
        success: false,
        message: "Technician account not found.",
      });
    }

    ticket.assignedTo = technician._id;
    ticket.status = "Assigned";
    ticket.timeline.push({
      status: "Assigned",
      updatedBy: req.user.id,
      note: note ? String(note).trim() : `Assigned to ${technician.name}`,
      timestamp: new Date(),
    });

    await ticket.save();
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

    ticket.status = nextStatus;
    ticket.timeline.push({
      status: nextStatus,
      updatedBy: userId,
      note: note ? String(note).trim() : `Status updated to ${nextStatus}`,
      timestamp: new Date(),
    });

    await ticket.save();
    return res.status(200).json({ success: true, ticket });
  } catch (err) {
    return next(err);
  }
}
