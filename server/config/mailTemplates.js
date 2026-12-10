/**
 * Centralized, plain and readable email templates for Nivas notifications.
 * Includes forgot-password and visitor pass lifecycle templates (created, checked in, checked out).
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

// Registry exported for uniform access across mailBus.js.
export const mailTemplates = Object.freeze({
  forgotPassword: forgotPasswordTemplate,
  visitorPassCreated: visitorPassCreatedTemplate,
  visitorCheckedIn: visitorCheckedInTemplate,
  visitorCheckedOut: visitorCheckedOutTemplate,
});

export default mailTemplates;
