/**
 * Society notices controller handling feed retrieval (pinned first),
 * admin announcement publishing, and deletion.
 */
import Notice from "../models/Notice.js";

/**
 * GET /api/notices
 * Returns all notices sorted with pinned notices first, then newest first.
 */
export async function listNotices(_req, res, next) {
  try {
    const notices = await Notice.find()
      .populate("createdBy", "name role")
      .sort({ pinned: -1, createdAt: -1 });

    return res.status(200).json({ success: true, notices });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/notices (admin only)
 */
export async function createNotice(req, res, next) {
  try {
    const { title, body, category, pinned } = req.body;
    if (!title || !body) {
      return res.status(400).json({
        success: false,
        message: "Notice title and body are required.",
      });
    }

    const notice = await Notice.create({
      title: String(title).trim(),
      body: String(body).trim(),
      category: category || undefined,
      pinned: Boolean(pinned),
      createdBy: req.user.id,
    });

    return res.status(201).json({ success: true, notice });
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
