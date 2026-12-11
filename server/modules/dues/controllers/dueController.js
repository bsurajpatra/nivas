/**
 * Maintenance dues controller handling resident/admin due lookups, idempotent monthly
 * due generation across flats, and payment settlement.
 */
import Flat from "../../auth/models/Flat.js";
import Due from "../models/Due.js";

/**
 * GET /api/dues
 * Residents see dues for their flat; admins see all dues plus aggregate summary totals.
 */
export async function listDues(req, res, next) {
  try {
    if (req.user.role === "resident") {
      if (!req.user.flatId) {
        return res.status(400).json({
          success: false,
          message: "Resident account is not linked to a flat.",
        });
      }
      const dues = await Due.find({ flatId: req.user.flatId })
        .populate("flatId", "block flatNumber")
        .sort({ billingMonth: -1 });
      return res.status(200).json({ success: true, dues });
    }

    const dues = await Due.find()
      .populate("flatId", "block flatNumber ownerName")
      .sort({ billingMonth: -1 });

    const summary = dues.reduce(
      (acc, due) => {
        if (due.status === "Pending") acc.totalPending += due.amount;
        else if (due.status === "Paid") acc.totalPaid += due.amount;
        else if (due.status === "Overdue") acc.totalOverdue += due.amount;
        return acc;
      },
      { totalPending: 0, totalPaid: 0, totalOverdue: 0 }
    );

    return res.status(200).json({ success: true, dues, summary });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/dues/generate (admin only)
 * Generates monthly dues for all flats (or specified flatIds) without duplicating
 * existing (flatId, billingMonth) entries.
 */
export async function generateMonthlyDues(req, res, next) {
  try {
    const { billingMonth, amount, flatIds } = req.body;
    if (!billingMonth || !/^\d{4}-\d{2}$/.test(String(billingMonth))) {
      return res.status(400).json({
        success: false,
        message: "Valid billingMonth (YYYY-MM) is required.",
      });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      return res.status(400).json({
        success: false,
        message: "A non-negative due amount is required.",
      });
    }

    const flatFilter =
      Array.isArray(flatIds) && flatIds.length > 0
        ? { _id: { $in: flatIds }, isActive: { $ne: false } }
        : { isActive: { $ne: false } };
    const flats = await Flat.find(flatFilter).select("_id");

    if (flats.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No matching flats found to generate dues.",
      });
    }

    // Use bulkWrite with $setOnInsert so existing (flatId, billingMonth) records stay untouched.
    const operations = flats.map((flat) => ({
      updateOne: {
        filter: { flatId: flat._id, billingMonth: String(billingMonth) },
        update: {
          $setOnInsert: {
            flatId: flat._id,
            billingMonth: String(billingMonth),
            amount: numericAmount,
            status: "Pending",
          },
        },
        upsert: true,
      },
    }));

    const result = await Due.bulkWrite(operations);
    return res.status(201).json({
      success: true,
      billingMonth: String(billingMonth),
      createdCount: result.upsertedCount || 0,
      totalFlatsTargeted: flats.length,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/dues/:id/pay (resident own flat or admin)
 * Marks a Pending or Overdue due as Paid with paidAt timestamp and transactionRef.
 */
export async function payDue(req, res, next) {
  try {
    const due = await Due.findById(req.params.id);
    if (!due) {
      return res.status(404).json({
        success: false,
        message: "Due record not found.",
      });
    }

    if (
      req.user.role === "resident" &&
      String(due.flatId) !== String(req.user.flatId)
    ) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: you can only pay dues for your own flat.",
      });
    }

    if (due.status === "Paid") {
      return res.status(400).json({
        success: false,
        message: "This due has already been paid.",
      });
    }

    due.status = "Paid";
    due.paidAt = new Date();
    due.transactionRef = `NVS-TXN-${Date.now()}`;
    await due.save();

    return res.status(200).json({ success: true, due });
  } catch (err) {
    return next(err);
  }
}
