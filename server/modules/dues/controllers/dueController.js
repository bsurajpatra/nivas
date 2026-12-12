/**
 * Maintenance dues controller handling resident/admin due lookups, server-side
 * pagination & filtering, idempotent monthly due generation, edit/delete/reminder
 * workflows, and payment settlement.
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
import Flat from "../../auth/models/Flat.js";
import User from "../../auth/models/User.js";
import { queueNoticePublishedEmails } from "../../notices/controllers/noticeController.js";
import Notice from "../../notices/models/Notice.js";
import Due, { DUE_STATUSES } from "../models/Due.js";
import DueConfig, {
  DEFAULT_MONTHLY_DUE_AMOUNT,
  DEFAULT_MONTHLY_DUE_KEY,
} from "../models/DueConfig.js";

async function getSavedMonthlyAmount() {
  const config = await DueConfig.findOne({ key: DEFAULT_MONTHLY_DUE_KEY })
    .select("monthlyAmount")
    .lean();
  return typeof config?.monthlyAmount === "number"
    ? config.monthlyAmount
    : DEFAULT_MONTHLY_DUE_AMOUNT;
}

function formatFlatLabel(flatDoc) {
  if (!flatDoc) return "—";
  return flatDoc.block
    ? `Block ${flatDoc.block} • Flat ${flatDoc.flatNumber}`
    : `Flat ${flatDoc.flatNumber}`;
}

async function resolveActorLabel(userId) {
  if (!userId) return null;
  const actor = await User.findById(userId).select("name role").lean();
  return actor ? { name: actor.name, role: actor.role } : null;
}

async function queueFlatDueEmails({ eventName, entries, actorUserId }) {
  try {
    if (!entries || entries.length === 0) return 0;
    const flatIds = [...new Set(entries.map((entry) => String(entry.flatId)))];
    const [occupants, actor] = await Promise.all([
      User.find({
        flatId: { $in: flatIds },
        isActive: { $ne: false },
        email: { $exists: true, $ne: "" },
      })
        .select("name email flatId")
        .lean(),
      resolveActorLabel(actorUserId),
    ]);

    const occupantsByFlat = new Map();
    for (const user of occupants) {
      const key = String(user.flatId);
      if (!occupantsByFlat.has(key)) {
        occupantsByFlat.set(key, []);
      }
      occupantsByFlat.get(key).push(user);
    }

    const payloads = [];
    for (const entry of entries) {
      const recipients = occupantsByFlat.get(String(entry.flatId)) || [];
      for (const recipient of recipients) {
        payloads.push({
          to: String(recipient.email).trim(),
          name: recipient.name,
          ...entry.payload,
          ...(eventName === MAIL_EVENTS.DUE_PAID
            ? { paidBy: actor }
            : { issuedBy: actor }),
        });
      }
    }

    if (payloads.length > 0) {
      enqueueBulkMailEvents(eventName, payloads);
    }
    return payloads.length;
  } catch (err) {
    console.error(`[Dues] Failed to queue ${eventName} emails:`, err.message);
    return 0;
  }
}

/**
 * GET /api/dues
 * Residents see dues for their flat; admins get paginated, searchable/filterable dues
 * alongside aggregate summary totals and status counts.
 */
export async function listDues(req, res, next) {
  try {
    const isResident = req.user.role === "resident";
    if (isResident && !req.user.flatId) {
      return res.status(400).json({
        success: false,
        message: "Resident account is not linked to a flat.",
      });
    }

    const { status, billingMonth, block, search } = req.query;
    const { isPaginated, page, limit, skip } = parsePaginationQuery(req.query);

    if (status && !DUE_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid due status filter. Allowed: ${DUE_STATUSES.join(", ")}.`,
      });
    }

    if (billingMonth && !/^\d{4}-\d{2}$/.test(String(billingMonth))) {
      return res.status(400).json({
        success: false,
        message: "Invalid billingMonth filter (expected YYYY-MM).",
      });
    }

    const baseMatch = {};
    if (isResident) {
      baseMatch.flatId = new mongoose.Types.ObjectId(req.user.flatId);
    }
    if (status) {
      baseMatch.status = status;
    }
    if (billingMonth) {
      baseMatch.billingMonth = String(billingMonth);
    }

    const pipeline = [
      { $match: baseMatch },
      {
        $lookup: {
          from: "flats",
          localField: "flatId",
          foreignField: "_id",
          as: "flatDoc",
          pipeline: [
            {
              $project: {
                _id: 1,
                block: 1,
                flatNumber: 1,
                ownerName: 1,
                occupancyStatus: 1,
              },
            },
          ],
        },
      },
      {
        $addFields: {
          flatId: { $ifNull: [{ $arrayElemAt: ["$flatDoc", 0] }, null] },
        },
      },
      { $project: { flatDoc: 0 } },
      {
        $lookup: {
          from: "users",
          localField: "flatId._id",
          foreignField: "flatId",
          as: "occupants",
          pipeline: [
            { $match: { isActive: { $ne: false } } },
            { $sort: { name: 1 } },
            { $project: { _id: 1, name: 1, email: 1 } },
          ],
        },
      },
    ];

    const postLookupMatch = {};
    const cleanBlock = typeof block === "string" ? block.trim() : "";
    if (cleanBlock) {
      postLookupMatch["flatId.block"] = cleanBlock;
    }

    const trimmedSearch = typeof search === "string" ? search.trim() : "";
    if (trimmedSearch) {
      const regex = new RegExp(escapeRegex(trimmedSearch), "i");
      postLookupMatch.$or = [
        { billingMonth: regex },
        { status: regex },
        { transactionRef: regex },
        { "flatId.block": regex },
        { "flatId.flatNumber": regex },
        { "flatId.ownerName": regex },
        { "occupants.name": regex },
      ];
    }

    if (Object.keys(postLookupMatch).length > 0) {
      pipeline.push({ $match: postLookupMatch });
    }

    pipeline.push({
      $sort: {
        billingMonth: -1,
        "flatId.block": 1,
        "flatId.flatNumber": 1,
        createdAt: -1,
      },
    });

    const hasAnyFilter = Boolean(
      status || billingMonth || cleanBlock || trimmedSearch
    );
    const shouldIncludeCounts = req.query.includeCounts === "true";
    const countScope = isResident ? { flatId: req.user.flatId } : {};

    let dues = [];
    let pagination = null;
    let filteredSummary = null;

    if (isPaginated) {
      const facetSpec = {
        items: [{ $skip: skip }, { $limit: limit }],
        totalCount: [{ $count: "count" }],
      };
      if (hasAnyFilter) {
        facetSpec.filteredSummary = [
          {
            $group: {
              _id: "$status",
              amount: { $sum: "$amount" },
              count: { $sum: 1 },
            },
          },
        ];
      }
      pipeline.push({ $facet: facetSpec });

      const [[result], countsData, monthlyAmount] = await Promise.all([
        Due.aggregate(pipeline),
        shouldIncludeCounts
          ? Promise.all([
              Due.countDocuments(countScope),
              Due.countDocuments({ ...countScope, status: "Pending" }),
              Due.countDocuments({ ...countScope, status: "Overdue" }),
            ])
          : Promise.resolve(null),
        getSavedMonthlyAmount(),
      ]);

      dues = result?.items || [];
      const totalItems = result?.totalCount?.[0]?.count || 0;
      pagination = buildPaginationMeta(totalItems, page, limit);

      if (hasAnyFilter) {
        filteredSummary = formatSummaryRows(
          result?.filteredSummary || []
        ).summary;
      }

      const counts = countsData
        ? {
            totalCount: countsData[0],
            pendingCount: countsData[1],
            overdueCount: countsData[2],
            unpaidCount: countsData[1] + countsData[2],
          }
        : undefined;

      return res.status(200).json({
        success: true,
        dues,
        filteredSummary,
        monthlyAmount,
        ...(counts ? { counts } : {}),
        pagination,
      });
    }

    const [allDues, countsData, monthlyAmount] = await Promise.all([
      Due.aggregate(pipeline),
      shouldIncludeCounts
        ? Promise.all([
            Due.countDocuments(countScope),
            Due.countDocuments({ ...countScope, status: "Pending" }),
            Due.countDocuments({ ...countScope, status: "Overdue" }),
          ])
        : Promise.resolve(null),
      getSavedMonthlyAmount(),
    ]);

    if (hasAnyFilter) {
      filteredSummary = allDues.reduce(
        (acc, due) => {
          if (due.status === "Paid") acc.totalPaid += due.amount;
          else if (due.status === "Pending") acc.totalPending += due.amount;
          else if (due.status === "Overdue") acc.totalOverdue += due.amount;
          return acc;
        },
        { totalPending: 0, totalPaid: 0, totalOverdue: 0 }
      );
    }

    const counts = countsData
      ? {
          totalCount: countsData[0],
          pendingCount: countsData[1],
          overdueCount: countsData[2],
          unpaidCount: countsData[1] + countsData[2],
        }
      : undefined;

    return res.status(200).json({
      success: true,
      dues: allDues,
      filteredSummary,
      monthlyAmount,
      ...(counts ? { counts } : {}),
      pagination: null,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/dues/settings (admin only)
 * Updates the society's default monthly maintenance due amount.
 */
export async function updateDueSettings(req, res, next) {
  try {
    const numericAmount = Number(req.body?.monthlyAmount);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      return res.status(400).json({
        success: false,
        message: "A non-negative monthly due amount is required.",
      });
    }

    const config = await DueConfig.findOneAndUpdate(
      { key: DEFAULT_MONTHLY_DUE_KEY },
      {
        $set: {
          monthlyAmount: numericAmount,
          updatedBy: req.user.id,
        },
        $setOnInsert: {
          key: DEFAULT_MONTHLY_DUE_KEY,
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true }
    );

    return res.status(200).json({
      success: true,
      monthlyAmount: config.monthlyAmount,
    });
  } catch (err) {
    return next(err);
  }
}

function formatSummaryRows(rows = []) {
  const summary = { totalPending: 0, totalPaid: 0, totalOverdue: 0 };
  const counts = {
    totalCount: 0,
    paidCount: 0,
    pendingCount: 0,
    overdueCount: 0,
    unpaidCount: 0,
  };

  for (const row of rows) {
    const amount = Number(row.amount) || 0;
    const count = Number(row.count) || 0;
    counts.totalCount += count;

    if (row._id === "Paid") {
      summary.totalPaid += amount;
      counts.paidCount += count;
    } else if (row._id === "Pending") {
      summary.totalPending += amount;
      counts.pendingCount += count;
    } else if (row._id === "Overdue") {
      summary.totalOverdue += amount;
      counts.overdueCount += count;
    }
  }
  counts.unpaidCount = counts.pendingCount + counts.overdueCount;

  return { summary, counts };
}

/**
 * POST /api/dues/generate (admin only)
 * Generates monthly dues for targeted active flats without duplicating
 * existing (flatId, billingMonth) entries, and publishes a society notice
 * so recipients receive email notification via Notices.
 */
export async function generateMonthlyDues(req, res, next) {
  try {
    const {
      billingMonth,
      amount,
      targetScope = "all_active",
      block = "",
      flatIds,
    } = req.body;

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

    const cleanMonth = String(billingMonth);
    const flatFilter = { isActive: { $ne: false } };

    if (Array.isArray(flatIds) && flatIds.length > 0) {
      flatFilter._id = { $in: flatIds };
    } else if (targetScope === "occupied_only") {
      flatFilter.occupancyStatus = { $ne: "Vacant" };
    } else if (targetScope === "block") {
      const cleanBlock = String(block || "").trim();
      if (!cleanBlock) {
        return res.status(400).json({
          success: false,
          message: "Select a block when generating dues for a specific block.",
        });
      }
      flatFilter.block = cleanBlock;
    }

    const flats = await Flat.find(flatFilter)
      .select("_id block flatNumber")
      .lean();

    if (flats.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No matching active flats found to generate dues.",
      });
    }

    const operations = flats.map((flat) => ({
      updateOne: {
        filter: { flatId: flat._id, billingMonth: cleanMonth },
        update: {
          $setOnInsert: {
            flatId: flat._id,
            billingMonth: cleanMonth,
            amount: numericAmount,
            status: "Pending",
          },
        },
        upsert: true,
      },
    }));

    const result = await Due.bulkWrite(operations);
    const createdCount = result.upsertedCount || 0;

    let noticeCreated = false;
    if (createdCount > 0) {
      const scopeSummary =
        Array.isArray(flatIds) && flatIds.length > 0
          ? `${createdCount} selected flat(s)`
          : targetScope === "occupied_only"
            ? "occupied flats"
            : targetScope === "block"
              ? `Block ${String(block || "").trim()}`
              : "all active flats";

      const notice = await Notice.create({
        title: `Monthly Maintenance Dues (${cleanMonth})`,
        body: `Monthly maintenance dues of INR ${numericAmount} for ${cleanMonth} have been generated for ${scopeSummary}. Visit Maintenance Dues in the portal to review and complete payment.`,
        category: "Maintenance",
        audienceVisibility: "all_residents",
        listingVisibility: "published",
        createdBy: req.user.id,
        publishedAt: new Date(),
        publishedNotificationSent: true,
      });
      noticeCreated = true;
      await queueNoticePublishedEmails(notice, req.user.id);
    }

    return res.status(201).json({
      success: true,
      billingMonth: cleanMonth,
      createdCount,
      skippedCount: flats.length - createdCount,
      totalFlatsTargeted: flats.length,
      noticeCreated,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/dues/:id (admin only)
 * Updates amount or Pending/Overdue status on an unpaid due.
 */
export async function updateDue(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid due ID.",
      });
    }

    const due = await Due.findById(id);
    if (!due) {
      return res.status(404).json({
        success: false,
        message: "Due record not found.",
      });
    }

    if (due.status === "Paid") {
      return res.status(400).json({
        success: false,
        message: "Paid due receipts cannot be edited.",
      });
    }

    const { amount, status } = req.body;

    if (amount !== undefined) {
      const numericAmount = Number(amount);
      if (!Number.isFinite(numericAmount) || numericAmount < 0) {
        return res.status(400).json({
          success: false,
          message: "A non-negative due amount is required.",
        });
      }
      due.amount = numericAmount;
    }

    if (status !== undefined) {
      if (!["Pending", "Overdue"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Status can only be updated to Pending or Overdue here.",
        });
      }
      due.status = status;
    }

    await due.save();
    return res.status(200).json({ success: true, due });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/dues/:id (admin only)
 * Removes an unpaid due entry; protects paid receipts from deletion.
 */
export async function deleteDue(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid due ID.",
      });
    }

    const due = await Due.findById(id);
    if (!due) {
      return res.status(404).json({
        success: false,
        message: "Due record not found.",
      });
    }

    if (due.status === "Paid") {
      return res.status(400).json({
        success: false,
        message: "Paid due receipts cannot be deleted.",
      });
    }

    await due.deleteOne();
    return res.status(200).json({
      success: true,
      message: "Unpaid due record deleted.",
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/dues/:id/remind (admin only)
 * Queues a payment reminder email to linked active occupants of the due's flat.
 */
export async function remindDue(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid due ID.",
      });
    }

    const due = await Due.findById(id).populate("flatId", "block flatNumber");
    if (!due) {
      return res.status(404).json({
        success: false,
        message: "Due record not found.",
      });
    }

    if (due.status === "Paid") {
      return res.status(400).json({
        success: false,
        message: "This due is already paid.",
      });
    }

    if (!due.flatId) {
      return res.status(404).json({
        success: false,
        message: "Flat record for this due was not found.",
      });
    }

    const recipientCount = await queueFlatDueEmails({
      eventName: MAIL_EVENTS.DUE_REMINDER,
      actorUserId: req.user.id,
      entries: [
        {
          flatId: due.flatId._id,
          payload: {
            flatLabel: formatFlatLabel(due.flatId),
            billingMonth: due.billingMonth,
            amount: due.amount,
            status: due.status,
          },
        },
      ],
    });

    if (recipientCount === 0) {
      return res.status(404).json({
        success: false,
        message:
          "No active occupant with an email address is assigned to this flat.",
      });
    }

    return res.status(200).json({
      success: true,
      recipientCount,
      message: `Payment reminder queued for ${recipientCount} occupant(s).`,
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
    const due = await Due.findById(req.params.id).populate(
      "flatId",
      "block flatNumber"
    );
    if (!due) {
      return res.status(404).json({
        success: false,
        message: "Due record not found.",
      });
    }

    const flatObjectId = due.flatId?._id || due.flatId;
    if (
      req.user.role === "resident" &&
      String(flatObjectId) !== String(req.user.flatId)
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

    if (flatObjectId) {
      await queueFlatDueEmails({
        eventName: MAIL_EVENTS.DUE_PAID,
        actorUserId: req.user.id,
        entries: [
          {
            flatId: flatObjectId,
            payload: {
              flatLabel: formatFlatLabel(due.flatId),
              billingMonth: due.billingMonth,
              amount: due.amount,
              transactionRef: due.transactionRef,
              paidAt: due.paidAt,
            },
          },
        ],
      });
    }

    return res.status(200).json({ success: true, due });
  } catch (err) {
    return next(err);
  }
}
