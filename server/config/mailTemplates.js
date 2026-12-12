/**
 * Centralized, plain and readable email templates for Nivas notifications.
 * Includes forgot-password, visitor pass lifecycle, and maintenance ticket lifecycle templates.
 */

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function shortTicketCode(ticketId) {
  if (!ticketId) return "—";
  return `#${String(ticketId).slice(-6).toUpperCase()}`;
}

function formatActorLabel(actor) {
  if (!actor?.name) return "";
  const rolePart = actor.role ? ` (${actor.role})` : "";
  const emailPart = actor.email ? ` — ${actor.email}` : "";
  return `${actor.name}${rolePart}${emailPart}`;
}

function buildTicketTemplate({
  recipientName,
  heading,
  subject,
  intro,
  rows = [],
  outro = "",
}) {
  const safeName = recipientName ? escapeHtml(recipientName) : "Member";
  const textRows = rows
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([label, value]) => `- ${label}: ${value}`);
  const htmlRows = rows
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(
      ([label, value]) =>
        `<li><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</li>`
    )
    .join("");

  return {
    subject,
    text: [
      `Hi ${recipientName || "Member"},`,
      "",
      intro,
      ...textRows,
      ...(outro ? ["", outro] : []),
      "",
      "— Nivas",
    ].join("\n"),
    html: simpleEmailHtml(
      heading,
      `
        <p>Hi ${safeName},</p>
        <p>${escapeHtml(intro)}</p>
        <ul>${htmlRows}</ul>
        ${outro ? `<p style="font-size: 13px; color: #555555;">${escapeHtml(outro)}</p>` : ""}
      `
    ),
  };
}

function simpleEmailHtml(heading, bodyHtml) {
  return `
    <div style="font-family: Arial, sans-serif; color: #222222; line-height: 1.5;">
      <h3 style="margin: 0 0 12px;">${escapeHtml(heading)}</h3>
      ${bodyHtml}
      <p style="margin-top: 16px; color: #555555; font-size: 13px;">— Nivas</p>
    </div>
  `.trim();
}

/**
 * Forgot-password email template containing a single-use reset link and expiry notice.
 */
export function forgotPasswordTemplate({ name, resetUrl, expiryMins }) {
  const safeName = name ? escapeHtml(name) : "Resident";
  const safeUrl = escapeHtml(resetUrl);

  return {
    subject: "Reset your Nivas password",
    text: [
      `Hi ${name || "Resident"},`,
      "",
      "We received a request to reset your Nivas account password.",
      `Open this link within ${expiryMins} minute(s) to set a new password:`,
      resetUrl,
      "",
      "If you did not request this reset, you can safely ignore this email.",
      "",
      "— Nivas",
    ].join("\n"),
    html: simpleEmailHtml(
      "Reset your Nivas password",
      `
        <p>Hi ${safeName},</p>
        <p>We received a request to reset your Nivas account password. This link expires in <strong>${escapeHtml(expiryMins)} minute(s)</strong>.</p>
        <p><a href="${safeUrl}">Reset Password</a></p>
        <p style="font-size: 13px; color: #555555;">Link: ${safeUrl}</p>
        <p style="font-size: 13px; color: #555555;">If you did not request this, you can safely ignore this email.</p>
      `
    ),
  };
}

/**
 * Sent to the resident when a new 6-digit visitor gate pass is created.
 */
export function visitorPassCreatedTemplate({
  name,
  visitorName,
  visitorType,
  passCode,
  flatNumber,
  validUntil,
}) {
  const safeName = name ? escapeHtml(name) : "Resident";
  const expiryText = formatDateTime(validUntil);

  return {
    subject: `Visitor Pass Created (${passCode}) — ${visitorName}`,
    text: [
      `Hi ${name || "Resident"},`,
      "",
      "Your visitor pass has been created:",
      `- Visitor: ${visitorName} (${visitorType})`,
      `- Flat: ${flatNumber || "—"}`,
      `- Gate Code: ${passCode}`,
      `- Valid Until: ${expiryText}`,
      "",
      "— Nivas",
    ].join("\n"),
    html: simpleEmailHtml(
      "Visitor Pass Created",
      `
        <p>Hi ${safeName},</p>
        <p>Your visitor gate pass is ready:</p>
        <ul>
          <li><strong>Visitor:</strong> ${escapeHtml(visitorName)} (${escapeHtml(visitorType)})</li>
          <li><strong>Flat:</strong> ${escapeHtml(flatNumber || "—")}</li>
          <li><strong>Gate Code:</strong> <strong>${escapeHtml(passCode)}</strong></li>
          <li><strong>Valid Until:</strong> ${escapeHtml(expiryText)}</li>
        </ul>
      `
    ),
  };
}

/**
 * Sent to the resident when their visitor checks in at the gate.
 */
export function visitorCheckedInTemplate({
  name,
  visitorName,
  visitorType,
  passCode,
  flatNumber,
  checkInAt,
}) {
  const safeName = name ? escapeHtml(name) : "Resident";
  const checkInText = formatDateTime(checkInAt);

  return {
    subject: `Visitor Checked In — ${visitorName} (${passCode})`,
    text: [
      `Hi ${name || "Resident"},`,
      "",
      "Your visitor has checked in at the gate:",
      `- Visitor: ${visitorName} (${visitorType})`,
      `- Flat: ${flatNumber || "—"}`,
      `- Gate Code: ${passCode}`,
      `- Check-In Time: ${checkInText}`,
      "",
      "— Nivas",
    ].join("\n"),
    html: simpleEmailHtml(
      "Visitor Checked In",
      `
        <p>Hi ${safeName},</p>
        <p>Your visitor has checked in at the gate:</p>
        <ul>
          <li><strong>Visitor:</strong> ${escapeHtml(visitorName)} (${escapeHtml(visitorType)})</li>
          <li><strong>Flat:</strong> ${escapeHtml(flatNumber || "—")}</li>
          <li><strong>Gate Code:</strong> ${escapeHtml(passCode)}</li>
          <li><strong>Check-In Time:</strong> ${escapeHtml(checkInText)}</li>
        </ul>
      `
    ),
  };
}

/**
 * Sent to the resident when their visitor checks out at the gate.
 */
export function visitorCheckedOutTemplate({
  name,
  visitorName,
  visitorType,
  passCode,
  flatNumber,
  checkInAt,
  checkOutAt,
}) {
  const safeName = name ? escapeHtml(name) : "Resident";
  const checkInText = formatDateTime(checkInAt);
  const checkOutText = formatDateTime(checkOutAt);

  return {
    subject: `Visitor Checked Out — ${visitorName} (${passCode})`,
    text: [
      `Hi ${name || "Resident"},`,
      "",
      "Your visitor has checked out at the gate:",
      `- Visitor: ${visitorName} (${visitorType})`,
      `- Flat: ${flatNumber || "—"}`,
      `- Gate Code: ${passCode}`,
      `- Check-In Time: ${checkInText}`,
      `- Check-Out Time: ${checkOutText}`,
      "",
      "— Nivas",
    ].join("\n"),
    html: simpleEmailHtml(
      "Visitor Checked Out",
      `
        <p>Hi ${safeName},</p>
        <p>Your visitor has checked out at the gate:</p>
        <ul>
          <li><strong>Visitor:</strong> ${escapeHtml(visitorName)} (${escapeHtml(visitorType)})</li>
          <li><strong>Flat:</strong> ${escapeHtml(flatNumber || "—")}</li>
          <li><strong>Gate Code:</strong> ${escapeHtml(passCode)}</li>
          <li><strong>Check-In Time:</strong> ${escapeHtml(checkInText)}</li>
          <li><strong>Check-Out Time:</strong> ${escapeHtml(checkOutText)}</li>
        </ul>
      `
    ),
  };
}

/**
 * Acknowledgement sent to the resident when they raise a new ticket (Open).
 */
export function ticketCreatedResidentTemplate({
  name,
  ticketId,
  title,
  category,
  flatNumber,
  description,
}) {
  const code = shortTicketCode(ticketId);
  return buildTicketTemplate({
    recipientName: name,
    heading: "Maintenance Ticket Logged",
    subject: `Ticket Logged (${code}) — ${title}`,
    intro: "Your maintenance request has been logged and sent to the society admin:",
    rows: [
      ["Ticket ID", code],
      ["Title", title],
      ["Category", category],
      ["Flat", flatNumber || "—"],
      ["Status", "Open"],
      ["Description", description],
    ],
  });
}

/**
 * Alert sent to the admin when a resident creates a new ticket (Open).
 */
export function ticketCreatedAdminTemplate({
  name,
  ticketId,
  title,
  category,
  flatNumber,
  description,
  residentName,
  residentEmail,
}) {
  const code = shortTicketCode(ticketId);
  const residentLabel = residentEmail
    ? `${residentName || "Resident"} (${residentEmail})`
    : residentName || "Resident";

  return buildTicketTemplate({
    recipientName: name || "Admin",
    heading: "New Maintenance Ticket Raised",
    subject: `New Ticket (${code}) — ${title} (Flat ${flatNumber || "—"})`,
    intro: "A resident has raised a new maintenance ticket for assignment:",
    rows: [
      ["Ticket ID", code],
      ["Title", title],
      ["Category", category],
      ["Flat", flatNumber || "—"],
      ["Raised By", residentLabel],
      ["Status", "Open"],
      ["Description", description],
    ],
  });
}

/**
 * Assignment notice sent to the assigned technician (Assigned).
 */
export function ticketAssignedWorkerTemplate({
  name,
  ticketId,
  title,
  category,
  flatNumber,
  description,
  residentName,
  residentEmail,
  note,
  issuedBy,
}) {
  const code = shortTicketCode(ticketId);
  const residentLabel = residentEmail
    ? `${residentName || "Resident"} (${residentEmail})`
    : residentName || "Resident";

  return buildTicketTemplate({
    recipientName: name || "Technician",
    heading: "Ticket Assigned to You",
    subject: `Ticket Assigned (${code}) — ${title}`,
    intro: "You have been assigned a maintenance ticket:",
    rows: [
      ["Ticket ID", code],
      ["Title", title],
      ["Category", category],
      ["Flat", flatNumber || "—"],
      ["Resident", residentLabel],
      ["Status", "Assigned"],
      ["Description", description],
      ["Admin Note", note],
      ["Issued By", formatActorLabel(issuedBy)],
    ],
  });
}

/**
 * Assignment notification sent to the resident with assigned technician details.
 */
export function ticketAssignedResidentTemplate({
  name,
  ticketId,
  title,
  category,
  flatNumber,
  workerName,
  workerPhone,
  workerEmail,
  note,
  issuedBy,
}) {
  const code = shortTicketCode(ticketId);
  return buildTicketTemplate({
    recipientName: name,
    heading: "Technician Assigned to Your Ticket",
    subject: `Technician Assigned (${code}) — ${title}`,
    intro: "A technician has been assigned to your maintenance ticket:",
    rows: [
      ["Ticket ID", code],
      ["Title", title],
      ["Category", category],
      ["Flat", flatNumber || "—"],
      ["Status", "Assigned"],
      ["Technician Name", workerName || "—"],
      ["Technician Phone", workerPhone || "Not provided"],
      ["Technician Email", workerEmail || "—"],
      ["Note", note],
      ["Assigned By", formatActorLabel(issuedBy)],
    ],
  });
}

/**
 * Sent to the resident and assigning admin when work starts (In Progress).
 */
export function ticketInProgressTemplate({
  name,
  ticketId,
  title,
  category,
  flatNumber,
  workerName,
  note,
  updatedBy,
}) {
  const code = shortTicketCode(ticketId);
  return buildTicketTemplate({
    recipientName: name,
    heading: "Repair Work Started",
    subject: `Work In Progress (${code}) — ${title}`,
    intro: "Repair work has started on the maintenance ticket:",
    rows: [
      ["Ticket ID", code],
      ["Title", title],
      ["Category", category],
      ["Flat", flatNumber || "—"],
      ["Status", "In Progress"],
      ["Technician", workerName || "—"],
      ["Updated By", formatActorLabel(updatedBy)],
      ["Note", note],
    ],
  });
}

/**
 * Sent to the resident and assigning admin when the fix is completed (Resolved).
 */
export function ticketResolvedTemplate({
  name,
  ticketId,
  title,
  category,
  flatNumber,
  workerName,
  note,
  isResidentRecipient = false,
}) {
  const code = shortTicketCode(ticketId);
  return buildTicketTemplate({
    recipientName: name,
    heading: "Maintenance Fix Completed",
    subject: `Fix Completed (${code}) — ${title}`,
    intro: "The maintenance repair has been marked as Resolved:",
    rows: [
      ["Ticket ID", code],
      ["Title", title],
      ["Category", category],
      ["Flat", flatNumber || "—"],
      ["Status", "Resolved"],
      ["Completed By", workerName || "—"],
      ["Resolution Note", note],
    ],
    outro: isResidentRecipient
      ? "Please inspect the work and click Verify Fix in your Nivas portal to close this ticket."
      : "",
  });
}

/**
 * Sent to the assigning admin and assigned technician once the resident verifies the fix.
 */
export function ticketVerifiedTemplate({
  name,
  ticketId,
  title,
  category,
  flatNumber,
  residentName,
  note,
}) {
  const code = shortTicketCode(ticketId);
  return buildTicketTemplate({
    recipientName: name,
    heading: "Ticket Verified & Closed",
    subject: `Ticket Verified (${code}) — ${title}`,
    intro: "The resident has verified the repair and closed the maintenance ticket:",
    rows: [
      ["Ticket ID", code],
      ["Title", title],
      ["Category", category],
      ["Flat", flatNumber || "—"],
      ["Status", "Verified"],
      ["Verified By", residentName || "Resident"],
      ["Note", note],
    ],
  });
}

/**
 * Sent to targeted society members when a notice is published; intentionally includes
 * only the notice title and a portal link for full details.
 */
export function noticePublishedTemplate({ name, title, portalUrl }) {
  const safeName = name ? escapeHtml(name) : "Member";
  const safeUrl = escapeHtml(portalUrl);

  return {
    subject: `New Society Notice: ${title}`,
    text: [
      `Hi ${name || "Member"},`,
      "",
      "A new notice has been published on Nivas:",
      `- Title: ${title}`,
      "",
      `For more information, please visit the portal: ${portalUrl}`,
      "",
      "— Nivas",
    ].join("\n"),
    html: simpleEmailHtml(
      "New Society Notice",
      `
        <p>Hi ${safeName},</p>
        <p>A new notice has been published on Nivas:</p>
        <ul>
          <li><strong>Title:</strong> ${escapeHtml(title)}</li>
        </ul>
        <p>For more information, please visit the Nivas portal: <a href="${safeUrl}">Open Nivas Portal</a></p>
      `
    ),
  };
}

/**
 * Sent to the resident when an amenity slot booking is confirmed.
 */
export function bookingConfirmedTemplate({
  name,
  amenityName,
  flatNumber,
  date,
  startTime,
  endTime,
}) {
  return buildTicketTemplate({
    recipientName: name || "Resident",
    heading: "Amenity Booking Confirmed",
    subject: `Booking Confirmed — ${amenityName} (${date})`,
    intro: "Your amenity slot booking has been confirmed:",
    rows: [
      ["Amenity", amenityName],
      ["Flat", flatNumber || "—"],
      ["Date", date],
      ["Time Slot", `${startTime} – ${endTime}`],
      ["Status", "Confirmed"],
    ],
  });
}

/**
 * Sent to the resident when an admin cancels their amenity booking.
 */
export function bookingCancelledByAdminTemplate({
  name,
  amenityName,
  flatNumber,
  date,
  startTime,
  endTime,
  issuedBy,
}) {
  return buildTicketTemplate({
    recipientName: name || "Resident",
    heading: "Amenity Booking Cancelled",
    subject: `Amenity Booking Cancelled — ${amenityName} (${date})`,
    intro: "Your amenity slot reservation has been cancelled by an administrator:",
    rows: [
      ["Amenity", amenityName],
      ["Flat", flatNumber || "—"],
      ["Date", date],
      ["Time Slot", `${startTime} – ${endTime}`],
      ["Status", "Cancelled"],
      ["Cancelled By", formatActorLabel(issuedBy)],
    ],
  });
}

/**
 * Sent to the resident when a booking slot is rescheduled (by the resident or an admin).
 */
export function bookingRescheduledTemplate({
  name,
  amenityName,
  flatNumber,
  oldDate,
  oldStartTime,
  oldEndTime,
  newDate,
  newStartTime,
  newEndTime,
  issuedBy,
}) {
  return buildTicketTemplate({
    recipientName: name || "Resident",
    heading: "Amenity Booking Rescheduled",
    subject: `Booking Rescheduled — ${amenityName} (${newDate})`,
    intro: issuedBy
      ? "Your amenity slot reservation has been rescheduled by an administrator:"
      : "Your amenity slot reservation has been rescheduled:",
    rows: [
      ["Amenity", amenityName],
      ["Flat", flatNumber || "—"],
      ["Previous Slot", `${oldDate} • ${oldStartTime} – ${oldEndTime}`],
      ["New Slot", `${newDate} • ${newStartTime} – ${newEndTime}`],
      ["Status", "Confirmed (Rescheduled)"],
      ["Updated By", formatActorLabel(issuedBy)],
    ],
  });
}

/**
 * Portal account activation invite sent when an admin creates a resident or staff account.
 */
export function userInvitedTemplate({
  name,
  role,
  flatLabel,
  inviteUrl,
  expiryHours,
  issuedBy,
}) {
  const safeName = name ? escapeHtml(name) : "Member";
  const safeUrl = escapeHtml(inviteUrl);
  const roleLabel = String(role || "member");
  const assignmentText = flatLabel
    ? `${roleLabel} (${flatLabel})`
    : roleLabel;

  return {
    subject: "Activate your Nivas portal account",
    text: [
      `Hi ${name || "Member"},`,
      "",
      `An account has been created for you on Nivas as ${assignmentText}.`,
      `Open this link within ${expiryHours} hour(s) to set your password and sign in:`,
      inviteUrl,
      issuedBy ? `Invited by: ${formatActorLabel(issuedBy)}` : "",
      "",
      "— Nivas",
    ]
      .filter(Boolean)
      .join("\n"),
    html: simpleEmailHtml(
      "Activate Your Nivas Account",
      `
        <p>Hi ${safeName},</p>
        <p>Your Nivas portal account has been created for <strong>${escapeHtml(assignmentText)}</strong>.</p>
        <p>Set your password within <strong>${escapeHtml(expiryHours)} hour(s)</strong> to activate your access:</p>
        <p><a href="${safeUrl}">Set Password &amp; Sign In</a></p>
        <p style="font-size: 13px; color: #555555;">Link: ${safeUrl}</p>
        ${
          issuedBy
            ? `<p style="font-size: 13px; color: #555555;">Invited by: ${escapeHtml(formatActorLabel(issuedBy))}</p>`
            : ""
        }
      `
    ),
  };
}

/**
 * Sent when an administrator deactivates a resident or staff portal account.
 */
export function accountDeactivatedTemplate({ name, role, issuedBy }) {
  const safeName = name ? escapeHtml(name) : "Member";
  const roleLabel = String(role || "member");

  return {
    subject: "Your Nivas account has been deactivated",
    text: [
      `Hi ${name || "Member"},`,
      "",
      `Your Nivas portal account (${roleLabel}) has been deactivated by the society administration.`,
      "You will no longer be able to sign in or access the portal while the account remains deactivated.",
      issuedBy ? `Updated by: ${formatActorLabel(issuedBy)}` : "",
      "",
      "If you believe this is a mistake, please contact your society admin.",
      "",
      "— Nivas",
    ]
      .filter(Boolean)
      .join("\n"),
    html: simpleEmailHtml(
      "Account Deactivated",
      `
        <p>Hi ${safeName},</p>
        <p>Your Nivas portal account (<strong>${escapeHtml(roleLabel)}</strong>) has been deactivated by the society administration.</p>
        <p>You will no longer be able to sign in or access the portal while the account remains deactivated.</p>
        ${
          issuedBy
            ? `<p style="font-size: 13px; color: #555555;">Updated by: ${escapeHtml(formatActorLabel(issuedBy))}</p>`
            : ""
        }
        <p style="font-size: 13px; color: #555555;">If you believe this is a mistake, please contact your society admin.</p>
      `
    ),
  };
}

/**
 * Sent after a user successfully resets their password using a reset token.
 */
export function passwordResetSuccessTemplate({ name, loginUrl }) {
  const safeName = name ? escapeHtml(name) : "Member";
  const safeLoginUrl = escapeHtml(loginUrl);

  return {
    subject: "Your Nivas password has been reset",
    text: [
      `Hi ${name || "Member"},`,
      "",
      "Your Nivas account password was reset successfully.",
      `You can sign in here: ${loginUrl}`,
      "",
      "If you did not perform this change, please reset your password immediately or contact your society admin.",
      "",
      "— Nivas",
    ].join("\n"),
    html: simpleEmailHtml(
      "Password Reset Successful",
      `
        <p>Hi ${safeName},</p>
        <p>Your Nivas account password was reset successfully.</p>
        <p><a href="${safeLoginUrl}">Sign In to Nivas</a></p>
        <p style="font-size: 13px; color: #555555;">If you did not perform this change, please contact your society admin immediately.</p>
      `
    ),
  };
}

/**
 * Sent after an invited new user sets their password and activates their portal account.
 */
export function passwordSetupSuccessTemplate({ name, role, loginUrl }) {
  const safeName = name ? escapeHtml(name) : "Member";
  const safeLoginUrl = escapeHtml(loginUrl);
  const roleLabel = String(role || "member");

  return {
    subject: "Welcome to Nivas — Your account is active",
    text: [
      `Hi ${name || "Member"},`,
      "",
      `Your Nivas portal password has been set and your ${roleLabel} account is now active.`,
      `Sign in to your portal here: ${loginUrl}`,
      "",
      "— Nivas",
    ].join("\n"),
    html: simpleEmailHtml(
      "Account Activated",
      `
        <p>Hi ${safeName},</p>
        <p>Your password has been set and your <strong>${escapeHtml(roleLabel)}</strong> portal account is now active.</p>
        <p><a href="${safeLoginUrl}">Sign In to Nivas</a></p>
      `
    ),
  };
}

/**
 * Sent when an occupant is assigned to a flat (to both owner & occupant, or once to owner if same).
 */
export function flatOccupantAssignedTemplate({
  name,
  recipientKind = "occupant",
  flatLabel,
  occupancyStatus,
  ownerName = "",
  occupantName = "",
  issuedBy,
  portalUrl,
}) {
  const safeName = name ? escapeHtml(name) : "Member";
  const safePortalUrl = portalUrl ? escapeHtml(portalUrl) : "";
  const isOwnerOnlySame = recipientKind === "owner_and_occupant";
  const isOwnerNotice = recipientKind === "owner";

  let subject = `Flat Assigned — ${flatLabel}`;
  let heading = "Flat Assignment Confirmed";
  let summaryLine = `You have been assigned as the Occupant for ${flatLabel} (${occupancyStatus}).`;

  if (isOwnerOnlySame) {
    summaryLine = `You have been assigned as both the Owner and Occupant for ${flatLabel} (${occupancyStatus}).`;
  } else if (isOwnerNotice) {
    subject = `Occupant Assigned to ${flatLabel}`;
    heading = "Flat Occupant Updated";
    summaryLine = `${occupantName || "A member"} has been assigned as the Occupant for your flat ${flatLabel} (${occupancyStatus}).`;
  }

  const accessNote = isOwnerNotice
    ? "Flat-linked resident portal features (bookings, maintenance tickets, visitor passes, and dues) remain tied to the assigned occupant profile."
    : "Flat-linked resident portal features for this unit are now active on your profile.";

  return {
    subject,
    text: [
      `Hi ${name || "Member"},`,
      "",
      summaryLine,
      !isOwnerNotice && !isOwnerOnlySame && ownerName
        ? `- Property Owner: ${ownerName}`
        : "",
      accessNote,
      issuedBy ? `Updated by: ${formatActorLabel(issuedBy)}` : "",
      portalUrl ? `Visit Nivas Portal: ${portalUrl}` : "",
      "",
      "— Nivas",
    ]
      .filter(Boolean)
      .join("\n"),
    html: simpleEmailHtml(
      heading,
      `
        <p>Hi ${safeName},</p>
        <p>${escapeHtml(summaryLine)}</p>
        ${
          !isOwnerNotice && !isOwnerOnlySame && ownerName
            ? `<p><strong>Property Owner:</strong> ${escapeHtml(ownerName)}</p>`
            : ""
        }
        <p>${escapeHtml(accessNote)}</p>
        ${
          issuedBy
            ? `<p style="font-size: 13px; color: #555555;">Updated by: ${escapeHtml(formatActorLabel(issuedBy))}</p>`
            : ""
        }
        ${
          safePortalUrl
            ? `<p><a href="${safePortalUrl}">Open Nivas Portal</a></p>`
            : ""
        }
      `
    ),
  };
}

/**
 * Sent when a flat is marked Vacant or an occupant is unassigned from the flat.
 */
export function flatVacatedTemplate({
  name,
  recipientKind = "occupant",
  flatLabel,
  ownerName = "",
  previousOccupantName = "",
  issuedBy,
  portalUrl,
}) {
  const safeName = name ? escapeHtml(name) : "Member";
  const safePortalUrl = portalUrl ? escapeHtml(portalUrl) : "";
  const isOwnerOnlySame = recipientKind === "owner_and_occupant";
  const isOwnerNotice = recipientKind === "owner";

  let subject = `Flat Vacated — ${flatLabel}`;
  let heading = "Flat Occupancy Updated";
  let summaryLine = `You have been unassigned from ${flatLabel} as the unit has been marked Vacant.`;

  if (isOwnerOnlySame) {
    subject = `Flat Marked Vacant — ${flatLabel}`;
    heading = "Flat Marked Vacant";
    summaryLine = `Your flat ${flatLabel} has been marked as Vacant and your occupant assignment has been removed.`;
  } else if (isOwnerNotice) {
    subject = `Flat Marked Vacant — ${flatLabel}`;
    heading = "Flat Marked Vacant";
    summaryLine = previousOccupantName
      ? `Your flat ${flatLabel} has been marked as Vacant and previous occupant ${previousOccupantName} has been unassigned.`
      : `Your flat ${flatLabel} has been marked as Vacant.`;
  }

  const accessNote = isOwnerNotice
    ? ownerName
      ? `Ownership details for ${ownerName} remain recorded on this unit.`
      : ""
    : "Flat-linked resident portal actions for this unit are no longer active on your profile.";

  return {
    subject,
    text: [
      `Hi ${name || "Member"},`,
      "",
      summaryLine,
      accessNote,
      !isOwnerNotice && !isOwnerOnlySame && ownerName
        ? `- Property Owner: ${ownerName}`
        : "",
      issuedBy ? `Updated by: ${formatActorLabel(issuedBy)}` : "",
      portalUrl ? `Visit Nivas Portal: ${portalUrl}` : "",
      "",
      "— Nivas",
    ]
      .filter(Boolean)
      .join("\n"),
    html: simpleEmailHtml(
      heading,
      `
        <p>Hi ${safeName},</p>
        <p>${escapeHtml(summaryLine)}</p>
        ${accessNote ? `<p>${escapeHtml(accessNote)}</p>` : ""}
        ${
          !isOwnerNotice && !isOwnerOnlySame && ownerName
            ? `<p><strong>Property Owner:</strong> ${escapeHtml(ownerName)}</p>`
            : ""
        }
        ${
          issuedBy
            ? `<p style="font-size: 13px; color: #555555;">Updated by: ${escapeHtml(formatActorLabel(issuedBy))}</p>`
            : ""
        }
        ${
          safePortalUrl
            ? `<p><a href="${safePortalUrl}">Open Nivas Portal</a></p>`
            : ""
        }
      `
    ),
  };
}

/**
 * Sent by an admin to remind flat occupants about a Pending or Overdue due.
 */
export function dueReminderTemplate({
  name,
  flatLabel,
  billingMonth,
  amount,
  status,
  issuedBy,
  portalUrl,
}) {
  const safeName = name ? escapeHtml(name) : "Resident";
  const safePortalUrl = portalUrl ? escapeHtml(portalUrl) : "";

  return {
    subject: `Payment Reminder (${status}) — ${billingMonth} • ${flatLabel}`,
    text: [
      `Hi ${name || "Resident"},`,
      "",
      `This is a reminder for your ${String(status || "Pending").toLowerCase()} maintenance due:`,
      `- Flat: ${flatLabel}`,
      `- Billing Month: ${billingMonth}`,
      `- Amount: INR ${amount}`,
      `- Current Status: ${status}`,
      issuedBy ? `Reminder sent by: ${formatActorLabel(issuedBy)}` : "",
      portalUrl ? `Pay via Nivas Portal: ${portalUrl}` : "",
      "",
      "— Nivas",
    ]
      .filter(Boolean)
      .join("\n"),
    html: simpleEmailHtml(
      "Maintenance Due Reminder",
      `
        <p>Hi ${safeName},</p>
        <p>This is a friendly reminder regarding your unpaid maintenance due for <strong>${escapeHtml(flatLabel)}</strong>:</p>
        <ul>
          <li><strong>Billing Month:</strong> ${escapeHtml(billingMonth)}</li>
          <li><strong>Amount:</strong> INR ${escapeHtml(amount)}</li>
          <li><strong>Status:</strong> ${escapeHtml(status)}</li>
        </ul>
        ${
          issuedBy
            ? `<p style="font-size: 13px; color: #555555;">Reminder sent by: ${escapeHtml(formatActorLabel(issuedBy))}</p>`
            : ""
        }
        ${
          safePortalUrl
            ? `<p><a href="${safePortalUrl}">Pay Now in Nivas</a></p>`
            : ""
        }
      `
    ),
  };
}

/**
 * Sent to flat occupants when a maintenance due is settled as Paid.
 */
export function duePaidTemplate({
  name,
  flatLabel,
  billingMonth,
  amount,
  transactionRef,
  paidAt,
  paidBy,
  portalUrl,
}) {
  const safeName = name ? escapeHtml(name) : "Resident";
  const safePortalUrl = portalUrl ? escapeHtml(portalUrl) : "";
  const paidDateText = formatDateTime(paidAt);

  return {
    subject: `Payment Receipt (${billingMonth}) — ${flatLabel}`,
    text: [
      `Hi ${name || "Resident"},`,
      "",
      `Your maintenance payment for ${flatLabel} has been recorded:`,
      `- Billing Month: ${billingMonth}`,
      `- Amount Paid: INR ${amount}`,
      `- Transaction Ref: ${transactionRef || "—"}`,
      `- Paid On: ${paidDateText}`,
      paidBy ? `Recorded by: ${formatActorLabel(paidBy)}` : "",
      portalUrl ? `View receipt in Nivas Portal: ${portalUrl}` : "",
      "",
      "— Nivas",
    ]
      .filter(Boolean)
      .join("\n"),
    html: simpleEmailHtml(
      "Maintenance Payment Receipt",
      `
        <p>Hi ${safeName},</p>
        <p>Your maintenance payment for <strong>${escapeHtml(flatLabel)}</strong> is confirmed:</p>
        <ul>
          <li><strong>Billing Month:</strong> ${escapeHtml(billingMonth)}</li>
          <li><strong>Amount Paid:</strong> INR ${escapeHtml(amount)}</li>
          <li><strong>Transaction Ref:</strong> <strong>${escapeHtml(transactionRef || "—")}</strong></li>
          <li><strong>Paid On:</strong> ${escapeHtml(paidDateText)}</li>
        </ul>
        ${
          paidBy
            ? `<p style="font-size: 13px; color: #555555;">Recorded by: ${escapeHtml(formatActorLabel(paidBy))}</p>`
            : ""
        }
        ${
          safePortalUrl
            ? `<p><a href="${safePortalUrl}">Open Nivas Portal</a></p>`
            : ""
        }
      `
    ),
  };
}

// Registry exported for uniform access across mailBus.js.
export const mailTemplates = Object.freeze({
  forgotPassword: forgotPasswordTemplate,
  userInvited: userInvitedTemplate,
  accountDeactivated: accountDeactivatedTemplate,
  passwordResetSuccess: passwordResetSuccessTemplate,
  passwordSetupSuccess: passwordSetupSuccessTemplate,
  flatOccupantAssigned: flatOccupantAssignedTemplate,
  flatVacated: flatVacatedTemplate,
  dueReminder: dueReminderTemplate,
  duePaid: duePaidTemplate,
  visitorPassCreated: visitorPassCreatedTemplate,
  visitorCheckedIn: visitorCheckedInTemplate,
  visitorCheckedOut: visitorCheckedOutTemplate,
  ticketCreatedResident: ticketCreatedResidentTemplate,
  ticketCreatedAdmin: ticketCreatedAdminTemplate,
  ticketAssignedWorker: ticketAssignedWorkerTemplate,
  ticketAssignedResident: ticketAssignedResidentTemplate,
  ticketInProgress: ticketInProgressTemplate,
  ticketResolved: ticketResolvedTemplate,
  ticketVerified: ticketVerifiedTemplate,
  noticePublished: noticePublishedTemplate,
  bookingConfirmed: bookingConfirmedTemplate,
  bookingCancelledByAdmin: bookingCancelledByAdminTemplate,
  bookingRescheduled: bookingRescheduledTemplate,
});

export default mailTemplates;
