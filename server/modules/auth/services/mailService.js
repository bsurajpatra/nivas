/**
 * Nodemailer transport and transactional email helpers for auth flows.
 * Reads SMTP credentials, sender address, client URL, and expiry strictly from env.
 */
import nodemailer from "nodemailer";
import { env } from "../../../config/env.js";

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

/**
 * Sends a password reset email containing a single-use link to
 * `${env.clientUrl}/reset-password?token=<rawToken>` and expiration window notice.
 */
export async function sendPasswordResetEmail({ to, name, rawToken }) {
  const resetUrl = `${env.clientUrl}/reset-password?token=${encodeURIComponent(
    rawToken
  )}`;
  const expiryMins = env.resetTokenExpiryMins;

  await mailTransporter.sendMail({
    from: env.mailFrom,
    to,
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
    html: `
      <div style="font-family: Arial, sans-serif; color: #18222B; line-height: 1.5;">
        <h2 style="color: #1E3A4C; margin-bottom: 8px;">Reset your Nivas password</h2>
        <p>Hi ${name || "there"},</p>
        <p>We received a request to reset your Nivas account password. This link expires in <strong>${expiryMins} minute(s)</strong>.</p>
        <p style="margin: 20px 0;">
          <a href="${resetUrl}" style="background-color: #D96B43; color: #FFFFFF; padding: 10px 18px; border-radius: 8px; text-decoration: none; font-weight: bold;">
            Reset Password
          </a>
        </p>
        <p style="font-size: 12px; color: #5A6872;">Or copy this link: ${resetUrl}</p>
        <p style="font-size: 12px; color: #5A6872;">If you did not request this, you can safely ignore this email.</p>
      </div>
    `,
  });
}
