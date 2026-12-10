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
  TICKET_CREATED_RESIDENT: "mail:ticketCreatedResident",
  TICKET_CREATED_ADMIN: "mail:ticketCreatedAdmin",
  TICKET_ASSIGNED_WORKER: "mail:ticketAssignedWorker",
  TICKET_ASSIGNED_RESIDENT: "mail:ticketAssignedResident",
  TICKET_IN_PROGRESS: "mail:ticketInProgress",
  TICKET_RESOLVED: "mail:ticketResolved",
  TICKET_VERIFIED: "mail:ticketVerified",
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
  [MAIL_EVENTS.TICKET_CREATED_RESIDENT]: (payload) => {
    if (!payload?.ticketId || !payload?.title) {
      throw new Error(
        "ticketId and title are required for ticketCreatedResident mail event."
      );
    }
    return mailTemplates.ticketCreatedResident(payload);
  },
  [MAIL_EVENTS.TICKET_CREATED_ADMIN]: (payload) => {
    if (!payload?.ticketId || !payload?.title) {
      throw new Error(
        "ticketId and title are required for ticketCreatedAdmin mail event."
      );
    }
    return mailTemplates.ticketCreatedAdmin(payload);
  },
  [MAIL_EVENTS.TICKET_ASSIGNED_WORKER]: (payload) => {
    if (!payload?.ticketId || !payload?.title) {
      throw new Error(
        "ticketId and title are required for ticketAssignedWorker mail event."
      );
    }
    return mailTemplates.ticketAssignedWorker(payload);
  },
  [MAIL_EVENTS.TICKET_ASSIGNED_RESIDENT]: (payload) => {
    if (!payload?.ticketId || !payload?.title) {
      throw new Error(
        "ticketId and title are required for ticketAssignedResident mail event."
      );
    }
    return mailTemplates.ticketAssignedResident(payload);
  },
  [MAIL_EVENTS.TICKET_IN_PROGRESS]: (payload) => {
    if (!payload?.ticketId || !payload?.title) {
      throw new Error(
        "ticketId and title are required for ticketInProgress mail event."
      );
    }
    return mailTemplates.ticketInProgress(payload);
  },
  [MAIL_EVENTS.TICKET_RESOLVED]: (payload) => {
    if (!payload?.ticketId || !payload?.title) {
      throw new Error(
        "ticketId and title are required for ticketResolved mail event."
      );
    }
    return mailTemplates.ticketResolved(payload);
  },
  [MAIL_EVENTS.TICKET_VERIFIED]: (payload) => {
    if (!payload?.ticketId || !payload?.title) {
      throw new Error(
        "ticketId and title are required for ticketVerified mail event."
      );
    }
    return mailTemplates.ticketVerified(payload);
  },
});

export const mailBus = new EventEmitter();

let listenersRegistered = false;

function extractMailAddress(rawFrom) {
  const match = String(rawFrom || "").match(/<([^>]+)>/);
  return (match ? match[1] : String(rawFrom || "")).trim();
}

/**
 * Keeps the verified MAIL_FROM no-reply address from .env for every outgoing mail
 * while dynamically setting the From display name to "<Actor Name> (<role>)"
 * when a user action triggers the event (or env.mailFrom for system emails).
 */
function resolveSenderHeaders(payload) {
  const actor = payload?.issuedBy || payload?.updatedBy;
  const baseAddress = extractMailAddress(env.mailFrom);

  if (actor?.name || actor?.role) {
    const roleTag = actor.role ? ` (${actor.role})` : "";
    const displayName = actor.name
      ? `${actor.name}${roleTag}`
      : `Nivas${roleTag}`;
    return {
      from: { name: displayName, address: baseAddress },
    };
  }

  return {
    from: env.mailFrom,
  };
}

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
        const senderHeaders = resolveSenderHeaders(payload);

        await mailTransporter.sendMail({
          ...senderHeaders,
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
