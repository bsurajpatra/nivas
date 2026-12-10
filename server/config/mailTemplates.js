/**
 * Centralized email template registry for Nivas transactional notifications.
 * Shares a branded HTML wrapper and HTML-escaping helper so new templates
 * (bookings, dues reminders, ticket updates, notices) can be added uniformly.
 */

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Wraps email body markup in a consistent Nivas terracotta/slate card layout.
 */
function wrapEmailHtml({ heading, bodyHtml }) {
  return `
    <div style="background-color: #FAF8F4; padding: 24px; font-family: Arial, sans-serif; color: #18222B; line-height: 1.6;">
      <div style="max-width: 560px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E2DBD0; border-radius: 16px; padding: 28px;">
        <p style="margin: 0 0 4px; font-size: 12px; font-weight: bold; letter-spacing: 0.12em; text-transform: uppercase; color: #D96B43;">
          Nivas Residential Operations
        </p>
        <h2 style="margin: 0 0 16px; color: #1E3A4C; font-size: 20px;">
          ${escapeHtml(heading)}
        </h2>
        ${bodyHtml}
      </div>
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
    ].join("\n"),
    html: wrapEmailHtml({
      heading: "Reset your Nivas password",
      bodyHtml: `
        <p style="margin: 0 0 12px;">Hi ${safeName},</p>
        <p style="margin: 0 0 16px;">
          We received a request to reset your Nivas account password. This link expires in
          <strong>${escapeHtml(expiryMins)} minute(s)</strong>.
        </p>
        <p style="margin: 22px 0;">
          <a href="${safeUrl}" style="display: inline-block; background-color: #D96B43; color: #FFFFFF; padding: 11px 20px; border-radius: 10px; text-decoration: none; font-weight: bold;">
            Reset Password
          </a>
        </p>
        <p style="margin: 0 0 8px; font-size: 12px; color: #5A6872;">
          Or copy this link into your browser:<br />
          <span style="word-break: break-all;">${safeUrl}</span>
        </p>
        <p style="margin: 16px 0 0; font-size: 12px; color: #5A6872;">
          If you did not request this reset, you can safely ignore this email.
        </p>
      `,
    }),
  };
}

// Registry exported for uniform access as additional Nivas mail templates are added.
export const mailTemplates = Object.freeze({
  forgotPassword: forgotPasswordTemplate,
});

export default mailTemplates;
