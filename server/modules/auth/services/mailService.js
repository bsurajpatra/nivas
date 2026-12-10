/**
 * Nodemailer transport and transactional email helpers for auth flows.
 * Reads SMTP credentials, sender address, client URL, and expiry strictly from env,
 * and renders message content from shared config/mailTemplates.js.
 */
import nodemailer from "nodemailer";
import { env } from "../../../config/env.js";
import { mailTemplates } from "../../../config/mailTemplates.js";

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
  const { subject, text, html } = mailTemplates.forgotPassword({
    name,
    resetUrl,
    expiryMins: env.resetTokenExpiryMins,
  });

  await mailTransporter.sendMail({
    from: env.mailFrom,
    to,
    subject,
    text,
    html,
  });
}
