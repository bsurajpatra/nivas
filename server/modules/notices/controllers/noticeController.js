/**
 * Society notices controller handling pinned-first feed retrieval, role-aware filtering
 * across split visibility options (audienceVisibility + listingVisibility),
 * independent visibility updates, admin publishing, and deletion.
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
 * GET /api/notices
 * - Admins see all notices (optionally filtered by audienceVisibility / listingVisibility).
 * - Residents see published notices targeted to "all_residents" or "residents_and_staff".
 * - Technicians & guards see published notices targeted to "residents_and_staff".
 * Results are always sorted pinned first, then newest first.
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
      // Treat legacy records missing visibility fields as default "all_residents" + "published".
      const allowedAudiences =
        req.user.role === "resident"
          ? ["all_residents", "residents_and_staff"]
          : ["residents_and_staff"];

      const audienceClause =
        req.user.role === "resident"
          ? {
              $or: [
                { audienceVisibility: { $in: allowedAudiences } },
                { audienceVisibility: { $exists: false } },
              ],
            }
          : { audienceVisibility: { $in: allowedAudiences } };

      filter.$and = [
        {
          $or: [
            { listingVisibility: "published" },
            { listingVisibility: { $exists: false } },
          ],
        },
        audienceClause,
      ];
    }

    const notices = await Notice.find(filter)
      .populate("createdBy", "name role")
      .sort({ pinned: -1, createdAt: -1 });

    return res.status(200).json({ success: true, notices });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/notices (admin only)
 * Creates a notice with independent audienceVisibility and listingVisibility settings.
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
      audienceVisibility: audienceVisibility || undefined,
      listingVisibility: listingVisibility || undefined,
      createdBy: req.user.id,
    });

    return res.status(201).json({ success: true, notice });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/notices/:id/visibility (admin only)
 * Updates audienceVisibility, listingVisibility, and/or pinned state independently.
 */
export async function updateNoticeVisibility(req, res, next) {
  try {
    const { audienceVisibility, listingVisibility, pinned } = req.body;

    if (
      audienceVisibility === undefined &&
      listingVisibility === undefined &&
      pinned === undefined
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Provide audienceVisibility, listingVisibility, or pinned to update.",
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

    if (audienceVisibility !== undefined) {
      notice.audienceVisibility = audienceVisibility;
    }
    if (listingVisibility !== undefined) {
      notice.listingVisibility = listingVisibility;
    }
    if (pinned !== undefined) {
      notice.pinned = Boolean(pinned);
    }

    await notice.save();
    return res.status(200).json({ success: true, notice });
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
