/**
 * Centralized EventEmitter-driven mail bus for Nivas.
 * Tightly binds registered MAIL_EVENTS constants to their config/mailTemplates.js
 * renderers and the single Nodemailer transporter, keeping controllers decoupled from SMTP.
 */
import { EventEmitter } from "node:events";
import nodemailer from "nodemailer";
import { env } from "./env.js";
import { mailTemplates } from "./mailTemplates.js";

export const MAIL_EVENTS = Object.freeze({
  FORGOT_PASSWORD: "mail:forgotPassword",
  VISITOR_PASS_CREATED: "mail:visitorPassCreated",
  VISITOR_CHECKED_IN: "mail:visitorCheckedIn",
  VISITOR_CHECKED_OUT: "mail:visitorCheckedOut",
});

const mailTransporter = nodemailer.createTransport({
  host: env.smtpHost,
  port: env.smtpPort,
  // Port 465 uses implicit TLS; other standard ports (e.g., 587) negotiate STARTTLS.
  secure: env.smtpPort === 465,
  auth: {
    user: env.smtpUser,
    pass: env.smtpPass,
  },
});

// Strict registry mapping every mail event to its payload validator & template builder.
const MAIL_BUILDERS = Object.freeze({
  [MAIL_EVENTS.FORGOT_PASSWORD]: ({ name, rawToken }) => {
    if (!rawToken) {
      throw new Error("rawToken is required for forgotPassword mail event.");
    }
    const resetUrl = `${env.clientUrl}/reset-password?token=${encodeURIComponent(
      rawToken
    )}`;
    return mailTemplates.forgotPassword({
      name,
      resetUrl,
      expiryMins: env.resetTokenExpiryMins,
    });
  },
  [MAIL_EVENTS.VISITOR_PASS_CREATED]: ({
    name,
    visitorName,
    visitorType,
    passCode,
    flatNumber,
    validUntil,
  }) => {
    if (!visitorName || !passCode) {
      throw new Error(
        "visitorName and passCode are required for visitorPassCreated mail event."
      );
    }
    return mailTemplates.visitorPassCreated({
      name,
      visitorName,
      visitorType,
      passCode,
      flatNumber,
      validUntil,
    });
  },
  [MAIL_EVENTS.VISITOR_CHECKED_IN]: ({
    name,
    visitorName,
    visitorType,
    passCode,
    flatNumber,
    checkInAt,
  }) => {
    if (!visitorName || !passCode) {
      throw new Error(
        "visitorName and passCode are required for visitorCheckedIn mail event."
      );
    }
    return mailTemplates.visitorCheckedIn({
      name,
      visitorName,
      visitorType,
      passCode,
      flatNumber,
      checkInAt,
    });
  },
  [MAIL_EVENTS.VISITOR_CHECKED_OUT]: ({
    name,
    visitorName,
    visitorType,
    passCode,
    flatNumber,
    checkInAt,
    checkOutAt,
  }) => {
    if (!visitorName || !passCode) {
      throw new Error(
        "visitorName and passCode are required for visitorCheckedOut mail event."
      );
    }
    return mailTemplates.visitorCheckedOut({
      name,
      visitorName,
      visitorType,
      passCode,
      flatNumber,
      checkInAt,
      checkOutAt,
    });
  },
});

export const mailBus = new EventEmitter();

let listenersRegistered = false;

/**
 * Registers one Nodemailer dispatch listener per registered MAIL_EVENTS key.
 * Idempotent so repeated imports never attach duplicate handlers.
 */
export function registerMailListeners() {
  if (listenersRegistered) return;

  for (const [eventName, buildMessage] of Object.entries(MAIL_BUILDERS)) {
    mailBus.on(eventName, async (payload) => {
      try {
        const { subject, text, html } = buildMessage(payload);
        await mailTransporter.sendMail({
          from: env.mailFrom,
          to: payload.to,
          subject,
          text,
          html,
        });
      } catch (err) {
        console.error(
          `[MailBus] Failed to dispatch "${eventName}" to ${payload?.to}:`,
          err.message
        );
      }
    });
  }

  listenersRegistered = true;
}

/**
 * Validates event registration + recipient and emits the mail event onto mailBus.
 * Throws synchronously for unknown events or missing recipient so bugs surface immediately.
 */
export function emitMailEvent(eventName, payload) {
  if (!Object.prototype.hasOwnProperty.call(MAIL_BUILDERS, eventName)) {
    throw new Error(`Unregistered mail event: "${eventName}"`);
  }
  if (!payload?.to || typeof payload.to !== "string" || !payload.to.trim()) {
    throw new Error(`Recipient email ("to") is required for "${eventName}".`);
  }

  registerMailListeners();
  return mailBus.emit(eventName, payload);
}

// Ensure listeners are active as soon as mailBus.js is imported.
registerMailListeners();
