/**
 * Society notices controller handling pinned-first feed retrieval across all
 * authenticated roles (resident, admin, technician, guard), split visibility controls
 * (audienceVisibility + listingVisibility), admin creation/updates, and deletion.
 */
import mongoose from "mongoose";
import {
  enqueueBulkMailEvents,
  MAIL_EVENTS,
} from "../../../config/mailBus.js";
import {
  buildPaginationMeta,
  escapeRegex,
  parsePaginationQuery,
} from "../../../utils/pagination.js";
import User from "../../auth/models/User.js";
import Notice, {
  NOTICE_AUDIENCE_VISIBILITIES,
  NOTICE_LISTING_VISIBILITIES,
} from "../models/Notice.js";

const AUDIENCE_TARGET_ROLES = Object.freeze({
  all_society: ["resident", "admin", "technician", "guard"],
  all_residents: ["resident"],
  residents_and_staff: ["resident", "technician", "guard"],
  admins_only: ["admin"],
});

/**
 * Resolves notice recipients by audienceVisibility and pushes one mail job per
 * unique email address onto the pooled FIFO mailBus queue without blocking HTTP.
 */
export async function queueNoticePublishedEmails(notice, actorUserId) {
  try {
    const targetRoles =
      AUDIENCE_TARGET_ROLES[notice.audienceVisibility] ||
      AUDIENCE_TARGET_ROLES.all_society;

    const [recipients, actor] = await Promise.all([
      User.find({
        role: { $in: targetRoles },
        isActive: { $ne: false },
        email: { $exists: true, $ne: "" },
      }).select("name email"),
      actorUserId ? User.findById(actorUserId).select("name role") : null,
    ]);

    const issuedBy = actor
      ? { name: actor.name, role: actor.role }
      : { name: "Nivas Admin", role: "admin" };

    const seenEmails = new Set();
    const payloads = [];
    for (const user of recipients) {
      const normalized = String(user.email || "").trim().toLowerCase();
      if (!normalized || seenEmails.has(normalized)) continue;
      seenEmails.add(normalized);
      payloads.push({
        to: user.email.trim(),
        name: user.name,
        title: notice.title,
        issuedBy,
      });
    }

    enqueueBulkMailEvents(MAIL_EVENTS.NOTICE_PUBLISHED, payloads);
  } catch (err) {
    console.error("[Notices] Failed to enqueue notice emails:", err.message);
  }
}

/**
 * Validates independent notice visibility fields when supplied in request payloads.
 */
function validateNoticeVisibilityFields({ audienceVisibility, listingVisibility }) {
  if (
    audienceVisibility !== undefined &&
    !NOTICE_AUDIENCE_VISIBILITIES.includes(audienceVisibility)
  ) {
    return `Invalid audienceVisibility. Allowed: ${NOTICE_AUDIENCE_VISIBILITIES.join(", ")}.`;
  }
  if (
    listingVisibility !== undefined &&
    !NOTICE_LISTING_VISIBILITIES.includes(listingVisibility)
  ) {
    return `Invalid listingVisibility. Allowed: ${NOTICE_LISTING_VISIBILITIES.join(", ")}.`;
  }
  return null;
}

/**
 * Maps each non-admin role to the published audienceVisibility scopes it may read.
 */
function getAllowedAudiencesForRole(role) {
  if (role === "resident") {
    return ["all_society", "all_residents", "residents_and_staff"];
  }
  if (role === "technician" || role === "guard") {
    return ["all_society", "residents_and_staff"];
  }
  return ["all_society"];
}

function getStartOfDay(dateValue) {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

/**
 * GET /api/notices
 * Accessible to all authenticated roles (resident, admin, technician, guard).
 * - Admins see all notices (optionally filtered by audienceVisibility / listingVisibility).
 * - Non-admins see published notices matching their role's allowed audience scopes
 *   from the start of the day their account was created.
 * Supports server-side pagination (?page, ?limit) and ?search, always sorted pinned first, then newest first.
 */
export async function listNotices(req, res, next) {
  try {
    const baseFilter = {};

    if (req.user.role === "admin") {
      const { audienceVisibility, listingVisibility } = req.query;
      const visibilityError = validateNoticeVisibilityFields({
        audienceVisibility,
        listingVisibility,
      });
      if (visibilityError) {
        return res.status(400).json({ success: false, message: visibilityError });
      }
      if (audienceVisibility) baseFilter.audienceVisibility = audienceVisibility;
      if (listingVisibility) baseFilter.listingVisibility = listingVisibility;
    } else {
      const allowedAudiences = getAllowedAudiencesForRole(req.user.role);
      const accountDayStart = req.user.createdAt
        ? getStartOfDay(req.user.createdAt)
        : null;

      baseFilter.$and = [
        {
          $or: [
            { listingVisibility: "published" },
            { listingVisibility: { $exists: false } },
          ],
        },
        {
          $or: [
            { audienceVisibility: { $in: allowedAudiences } },
            { audienceVisibility: { $exists: false } },
          ],
        },
      ];

      if (accountDayStart) {
        baseFilter.$and.push({
          $or: [
            { publishedAt: { $gte: accountDayStart } },
            { publishedAt: null, createdAt: { $gte: accountDayStart } },
            {
              publishedAt: { $exists: false },
              createdAt: { $gte: accountDayStart },
            },
          ],
        });
      }
    }

    const { isPaginated, page, limit, skip } = parsePaginationQuery(req.query);
    const userObjectId = new mongoose.Types.ObjectId(req.user.id);

    const [unreadCount, publishedCount, totalCount] = await Promise.all([
      Notice.countDocuments({ ...baseFilter, readBy: { $ne: userObjectId } }),
      Notice.countDocuments({
        ...baseFilter,
        $or: [
          { listingVisibility: "published" },
          { listingVisibility: { $exists: false } },
        ],
      }),
      Notice.countDocuments(baseFilter),
    ]);

    const pipeline = [
      { $match: baseFilter },
      {
        $lookup: {
          from: "users",
          localField: "createdBy",
          foreignField: "_id",
          as: "createdByDoc",
          pipeline: [{ $project: { name: 1, role: 1 } }],
        },
      },
      {
        $addFields: {
          createdBy: {
            $ifNull: [{ $arrayElemAt: ["$createdByDoc", 0] }, null],
          },
          isRead: {
            $in: [userObjectId, { $ifNull: ["$readBy", []] }],
          },
        },
      },
      { $project: { createdByDoc: 0 } },
    ];

    const trimmedSearch =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    if (trimmedSearch) {
      const regex = new RegExp(escapeRegex(trimmedSearch), "i");
      pipeline.push({
        $match: {
          $or: [
            { title: regex },
            { body: regex },
            { category: regex },
            { audienceVisibility: regex },
            { listingVisibility: regex },
            { "createdBy.name": regex },
          ],
        },
      });
    }

    pipeline.push({ $sort: { pinned: -1, createdAt: -1 } });

    let notices = [];
    let pagination = null;

    if (isPaginated) {
      pipeline.push({
        $facet: {
          items: [{ $skip: skip }, { $limit: limit }],
          totalCount: [{ $count: "count" }],
        },
      });
      const [result] = await Notice.aggregate(pipeline);
      notices = result?.items || [];
      const filteredTotal = result?.totalCount?.[0]?.count || 0;
      pagination = buildPaginationMeta(filteredTotal, page, limit);
    } else {
      notices = await Notice.aggregate(pipeline);
    }

    return res.status(200).json({
      success: true,
      notices,
      counts: { unreadCount, publishedCount, totalCount },
      pagination,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/notices (admin only)
 * Defaults audienceVisibility to "all_society" and listingVisibility to "published"
 * unless explicitly specified in the request body.
 */
export async function createNotice(req, res, next) {
  try {
    const {
      title,
      body,
      category,
      pinned,
      audienceVisibility,
      listingVisibility,
    } = req.body;

    if (!title || !body) {
      return res.status(400).json({
        success: false,
        message: "Notice title and body are required.",
      });
    }

    const visibilityError = validateNoticeVisibilityFields({
      audienceVisibility,
      listingVisibility,
    });
    if (visibilityError) {
      return res.status(400).json({ success: false, message: visibilityError });
    }

    const isPinned = pinned === true || pinned === "true";
    const resolvedListing = listingVisibility || "published";
    const shouldBroadcast = resolvedListing === "published";

    const notice = await Notice.create({
      title: String(title).trim(),
      body: String(body).trim(),
      category: category || undefined,
      pinned: isPinned,
      audienceVisibility: audienceVisibility || "all_society",
      listingVisibility: resolvedListing,
      createdBy: req.user.id,
      attachmentUrl: req.file ? `/uploads/${req.file.filename}` : "",
      attachmentName: req.file ? req.file.originalname || req.file.filename : "",
      attachmentMimeType: req.file ? req.file.mimetype || "" : "",
      publishedAt: shouldBroadcast ? new Date() : null,
      publishedNotificationSent: shouldBroadcast,
    });

    if (shouldBroadcast) {
      void queueNoticePublishedEmails(notice, req.user.id);
    }

    return res.status(201).json({ success: true, notice });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/notices/:id (admin only)
 * Updates notice content, category, pinned flag, and/or either visibility field independently.
 */
export async function updateNotice(req, res, next) {
  try {
    const {
      title,
      body,
      category,
      pinned,
      audienceVisibility,
      listingVisibility,
    } = req.body;

    if (
      title === undefined &&
      body === undefined &&
      category === undefined &&
      pinned === undefined &&
      audienceVisibility === undefined &&
      listingVisibility === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one notice field to update.",
      });
    }

    const visibilityError = validateNoticeVisibilityFields({
      audienceVisibility,
      listingVisibility,
    });
    if (visibilityError) {
      return res.status(400).json({ success: false, message: visibilityError });
    }

    const notice = await Notice.findById(req.params.id);
    if (!notice) {
      return res.status(404).json({
        success: false,
        message: "Notice not found.",
      });
    }

    if (title !== undefined) notice.title = String(title).trim();
    if (body !== undefined) notice.body = String(body).trim();
    if (category !== undefined) notice.category = category;
    if (pinned !== undefined) notice.pinned = Boolean(pinned);
    if (audienceVisibility !== undefined) {
      notice.audienceVisibility = audienceVisibility;
    }
    if (listingVisibility !== undefined) {
      notice.listingVisibility = listingVisibility;
    }

    if (
      notice.listingVisibility === "published" &&
      !notice.publishedAt
    ) {
      notice.publishedAt = new Date();
    }

    const shouldBroadcastOnPublish =
      notice.listingVisibility === "published" &&
      !notice.publishedNotificationSent;

    if (shouldBroadcastOnPublish) {
      notice.publishedNotificationSent = true;
    }

    await notice.save();

    if (shouldBroadcastOnPublish) {
      void queueNoticePublishedEmails(notice, req.user.id);
    }

    return res.status(200).json({ success: true, notice });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/notices/:id/visibility (admin only)
 * Convenience endpoint focused strictly on updating visibility/pinning options.
 */
export async function updateNoticeVisibility(req, res, next) {
  return updateNotice(req, res, next);
}

/**
 * PATCH /api/notices/:id/read (all authenticated roles)
 * Idempotently records the requesting user's ID in readBy so read state persists.
 */
export async function markNoticeAsRead(req, res, next) {
  try {
    // Do not bump updatedAt when a user merely marks a notice as read.
    const notice = await Notice.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { readBy: req.user.id } },
      { returnDocument: "after", timestamps: false }
    ).populate("createdBy", "name role");

    if (!notice) {
      return res.status(404).json({
        success: false,
        message: "Notice not found.",
      });
    }

    return res.status(200).json({
      success: true,
      notice: { ...notice.toObject(), isRead: true },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/notices/:id (admin only)
 */
export async function deleteNotice(req, res, next) {
  try {
    const deleted = await Notice.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Notice not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notice deleted.",
    });
  } catch (err) {
    return next(err);
  }
}
