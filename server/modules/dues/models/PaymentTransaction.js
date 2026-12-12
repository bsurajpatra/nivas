/**
 * Mongoose model recording every maintenance due payment gateway attempt
 * (Initiated, Success, Failed) for resident & admin audit transparency.
 */
import mongoose from "mongoose";

export const PAYMENT_TRANSACTION_STATUSES = Object.freeze([
  "Initiated",
  "Success",
  "Failed",
]);

export const PAYMENT_METHODS = Object.freeze([
  "UPI",
  "Card",
  "NetBanking",
  "Admin Settlement",
  "Mock Gateway",
]);

const paymentTransactionSchema = new mongoose.Schema(
  {
    dueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Due",
      required: true,
    },
    flatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Flat",
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    billingMonth: {
      type: String,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    gatewaySessionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    transactionRef: {
      type: String,
      default: "",
      trim: true,
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      default: "UPI",
    },
    status: {
      type: String,
      enum: PAYMENT_TRANSACTION_STATUSES,
      default: "Initiated",
    },
    failureReason: {
      type: String,
      default: "",
      trim: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

paymentTransactionSchema.index({ flatId: 1, createdAt: -1 });
paymentTransactionSchema.index({ dueId: 1, createdAt: -1 });

const PaymentTransaction = mongoose.model(
  "PaymentTransaction",
  paymentTransactionSchema
);
export default PaymentTransaction;
