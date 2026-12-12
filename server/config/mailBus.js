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
  USER_INVITED: "mail:userInvited",
  USER_DEACTIVATED: "mail:userDeactivated",
  PASSWORD_RESET_SUCCESS: "mail:passwordResetSuccess",
  PASSWORD_SETUP_SUCCESS: "mail:passwordSetupSuccess",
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
  NOTICE_PUBLISHED: "mail:noticePublished",
  BOOKING_CONFIRMED: "mail:bookingConfirmed",
  BOOKING_CANCELLED_BY_ADMIN: "mail:bookingCancelledByAdmin",
  BOOKING_RESCHEDULED: "mail:bookingRescheduled",
  FLAT_OCCUPANT_ASSIGNED: "mail:flatOccupantAssigned",
  FLAT_VACATED: "mail:flatVacated",
  DUE_REMINDER: "mail:dueReminder",
  DUE_PAID: "mail:duePaid",
});

const mailTransporter = nodemailer.createTransport({
  pool: true,
  maxConnections: 3,
  maxMessages: 100,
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
  [MAIL_EVENTS.USER_INVITED]: ({
    name,
    role,
    flatLabel,
    rawToken,
    expiryHours = 72,
    issuedBy,
  }) => {
    if (!rawToken) {
      throw new Error("rawToken is required for userInvited mail event.");
    }
    const inviteUrl = `${env.clientUrl}/reset-password?token=${encodeURIComponent(
      rawToken
    )}&invite=1`;
    return mailTemplates.userInvited({
      name,
      role,
      flatLabel,
      inviteUrl,
      expiryHours,
      issuedBy,
    });
  },
  [MAIL_EVENTS.USER_DEACTIVATED]: ({ name, role, issuedBy }) =>
    mailTemplates.accountDeactivated({ name, role, issuedBy }),
  [MAIL_EVENTS.PASSWORD_RESET_SUCCESS]: ({ name }) =>
    mailTemplates.passwordResetSuccess({
      name,
      loginUrl: `${env.clientUrl}/login`,
    }),
  [MAIL_EVENTS.PASSWORD_SETUP_SUCCESS]: ({ name, role }) =>
    mailTemplates.passwordSetupSuccess({
      name,
      role,
      loginUrl: `${env.clientUrl}/login`,
    }),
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
  [MAIL_EVENTS.NOTICE_PUBLISHED]: (payload) => {
    if (!payload?.title) {
      throw new Error("title is required for noticePublished mail event.");
    }
    return mailTemplates.noticePublished({
      name: payload.name,
      title: payload.title,
      portalUrl: env.clientUrl,
    });
  },
  [MAIL_EVENTS.BOOKING_CONFIRMED]: (payload) => {
    if (!payload?.amenityName || !payload?.date || !payload?.startTime) {
      throw new Error(
        "amenityName, date, and startTime are required for bookingConfirmed mail event."
      );
    }
    return mailTemplates.bookingConfirmed(payload);
  },
  [MAIL_EVENTS.BOOKING_CANCELLED_BY_ADMIN]: (payload) => {
    if (!payload?.amenityName || !payload?.date || !payload?.startTime) {
      throw new Error(
        "amenityName, date, and startTime are required for bookingCancelledByAdmin mail event."
      );
    }
    return mailTemplates.bookingCancelledByAdmin(payload);
  },
  [MAIL_EVENTS.BOOKING_RESCHEDULED]: (payload) => {
    if (!payload?.amenityName || !payload?.newDate || !payload?.newStartTime) {
      throw new Error(
        "amenityName, newDate, and newStartTime are required for bookingRescheduled mail event."
      );
    }
    return mailTemplates.bookingRescheduled(payload);
  },
  [MAIL_EVENTS.FLAT_OCCUPANT_ASSIGNED]: (payload) => {
    if (!payload?.flatLabel) {
      throw new Error(
        "flatLabel is required for flatOccupantAssigned mail event."
      );
    }
    return mailTemplates.flatOccupantAssigned({
      ...payload,
      portalUrl: env.clientUrl,
    });
  },
  [MAIL_EVENTS.FLAT_VACATED]: (payload) => {
    if (!payload?.flatLabel) {
      throw new Error("flatLabel is required for flatVacated mail event.");
    }
    return mailTemplates.flatVacated({
      ...payload,
      portalUrl: env.clientUrl,
    });
  },
  [MAIL_EVENTS.DUE_REMINDER]: (payload) => {
    if (!payload?.flatLabel || !payload?.billingMonth) {
      throw new Error(
        "flatLabel and billingMonth are required for dueReminder mail event."
      );
    }
    return mailTemplates.dueReminder({
      ...payload,
      portalUrl: env.clientUrl,
    });
  },
  [MAIL_EVENTS.DUE_PAID]: (payload) => {
    if (!payload?.flatLabel || !payload?.billingMonth) {
      throw new Error(
        "flatLabel and billingMonth are required for duePaid mail event."
      );
    }
    return mailTemplates.duePaid({
      ...payload,
      portalUrl: env.clientUrl,
    });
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

const MAX_CONCURRENT_SENDS = 2;
const QUEUE_SEND_DELAY_MS = 80;
const MAX_RETRY_ATTEMPTS = 2;

const pendingMailQueue = [];
let activeMailWorkers = 0;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientSmtpError(err) {
  const code = String(err?.code || "");
  const responseCode = Number(err?.responseCode || 0);
  if (["ETIMEDOUT", "ECONNRESET", "ECONNREFUSED", "ESOCKET"].includes(code)) {
    return true;
  }
  return [421, 450, 451, 452].includes(responseCode);
}

async function processMailJob(job) {
  const { eventName, payload, buildMessage } = job;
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
    if (job.attempts < MAX_RETRY_ATTEMPTS && isTransientSmtpError(err)) {
      job.attempts += 1;
      await sleep(300 * job.attempts);
      pendingMailQueue.push(job);
      return;
    }
    console.error(
      `[MailBus] Failed to dispatch "${eventName}" to ${payload?.to}:`,
      err.message
    );
  }
}

async function runMailWorker() {
  activeMailWorkers += 1;
  try {
    while (pendingMailQueue.length > 0) {
      const nextJob = pendingMailQueue.shift();
      if (!nextJob) continue;
      await processMailJob(nextJob);
      if (pendingMailQueue.length > 0) {
        await sleep(QUEUE_SEND_DELAY_MS);
      }
    }
  } finally {
    activeMailWorkers -= 1;
    if (pendingMailQueue.length > 0 && activeMailWorkers < MAX_CONCURRENT_SENDS) {
      void runMailWorker();
    }
  }
}

function enqueueMailJob(job) {
  pendingMailQueue.push(job);
  while (
    activeMailWorkers < MAX_CONCURRENT_SENDS &&
    pendingMailQueue.length > activeMailWorkers
  ) {
    void runMailWorker();
  }
}

/**
 * Registers one queued Nodemailer dispatch listener per registered MAIL_EVENTS key.
 * Bounding concurrency protects SMTP providers during bulk notice broadcasts.
 */
export function registerMailListeners() {
  if (listenersRegistered) return;

  for (const [eventName, buildMessage] of Object.entries(MAIL_BUILDERS)) {
    mailBus.on(eventName, (payload) => {
      enqueueMailJob({
        eventName,
        payload,
        buildMessage,
        attempts: 0,
      });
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

/**
 * Enqueues a batch of registered mail events safely onto the pooled FIFO mail queue.
 */
export function enqueueBulkMailEvents(eventName, payloads = []) {
  let queuedCount = 0;
  for (const payload of payloads) {
    if (!payload?.to || typeof payload.to !== "string" || !payload.to.trim()) {
      continue;
    }
    emitMailEvent(eventName, payload);
    queuedCount += 1;
  }
  return queuedCount;
}

export function getMailQueueStats() {
  return {
    queued: pendingMailQueue.length,
    activeWorkers: activeMailWorkers,
  };
}

// Ensure listeners are active as soon as mailBus.js is imported.
registerMailListeners();
