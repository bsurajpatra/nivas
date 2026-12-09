/**
 * Strict environment variable loader and startup validator using dotenv.
 * Fails fast on missing or invalid values (including SMTP & reset token expiry)
 * with zero fallback defaults anywhere in the codebase.
 */
import dotenv from "dotenv";

// Load environment variables from server/.env regardless of working directory.
dotenv.config({ path: new URL("../.env", import.meta.url) });

const requiredKeys = [
  "PORT",
  "MONGO_URI",
  "JWT_SECRET",
  "CLIENT_URL",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASS",
  "MAIL_FROM",
  "RESET_TOKEN_EXPIRY_MINS",
];

const missingKeys = requiredKeys.filter((key) => {
  const value = process.env[key];
  return typeof value !== "string" || value.trim() === "";
});

// Fail fast on startup if any required environment variable is missing or blank.
if (missingKeys.length > 0) {
  throw new Error(
    `Missing required environment variable(s): ${missingKeys.join(", ")}`
  );
}

function parsePositiveInt(key) {
  const raw = process.env[key].trim();
  const parsed = Number.parseInt(raw, 10);
  if (!/^\d+$/.test(raw) || !Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${key} value in .env: "${process.env[key]}"`);
  }
  return parsed;
}

export const env = Object.freeze({
  port: parsePositiveInt("PORT"),
  mongoUri: process.env.MONGO_URI.trim(),
  jwtSecret: process.env.JWT_SECRET.trim(),
  clientUrl: process.env.CLIENT_URL.trim().replace(/\/+$/, ""),
  smtpHost: process.env.SMTP_HOST.trim(),
  smtpPort: parsePositiveInt("SMTP_PORT"),
  smtpUser: process.env.SMTP_USER.trim(),
  smtpPass: process.env.SMTP_PASS.trim(),
  mailFrom: process.env.MAIL_FROM.trim(),
  resetTokenExpiryMins: parsePositiveInt("RESET_TOKEN_EXPIRY_MINS"),
});
