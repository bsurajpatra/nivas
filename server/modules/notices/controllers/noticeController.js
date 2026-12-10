/**
 * Society notices controller handling pinned-first feed retrieval across all
 * authenticated roles (resident, admin, technician, guard), split visibility controls
 * (audienceVisibility + listingVisibility), admin creation/updates, and deletion.
 */
import Notice, {
  NOTICE_AUDIENCE_VISIBILITIES,
  NOTICE_LISTING_VISIBILITIES,
} from "../models/Notice.js";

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

/**
 * GET /api/notices
 * Accessible to all authenticated roles (resident, admin, technician, guard).
 * - Admins see all notices (optionally filtered by audienceVisibility / listingVisibility).
 * - Non-admins see published notices matching their role's allowed audience scopes
 *   (defaulting legacy records without visibility fields to society-wide + published).
 * Always sorted pinned first, then newest first.
 */
export async function listNotices(req, res, next) {
  try {
    const filter = {};

    if (req.user.role === "admin") {
      const { audienceVisibility, listingVisibility } = req.query;
      const visibilityError = validateNoticeVisibilityFields({
        audienceVisibility,
        listingVisibility,
      });
      if (visibilityError) {
        return res.status(400).json({ success: false, message: visibilityError });
      }
      if (audienceVisibility) filter.audienceVisibility = audienceVisibility;
      if (listingVisibility) filter.listingVisibility = listingVisibility;
    } else {
      const allowedAudiences = getAllowedAudiencesForRole(req.user.role);

      filter.$and = [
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
    }

    const notices = await Notice.find(filter)
      .populate("createdBy", "name role")
      .sort({ pinned: -1, createdAt: -1 });

    const enrichedNotices = notices.map((doc) => {
      const obj = doc.toObject();
      const isRead =
        Array.isArray(obj.readBy) &&
        obj.readBy.some((uid) => String(uid) === String(req.user.id));
      return { ...obj, isRead };
    });

    return res.status(200).json({ success: true, notices: enrichedNotices });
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

    const notice = await Notice.create({
      title: String(title).trim(),
      body: String(body).trim(),
      category: category || undefined,
      pinned: Boolean(pinned),
      audienceVisibility: audienceVisibility || "all_society",
      listingVisibility: listingVisibility || "published",
      createdBy: req.user.id,
    });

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

    await notice.save();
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
