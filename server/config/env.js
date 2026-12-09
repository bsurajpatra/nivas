/**
 * Strict environment variable loader and startup validator using dotenv.
 * Fails fast on missing or invalid values with zero fallback defaults.
 */
import dotenv from "dotenv";

// Load environment variables from server/.env regardless of working directory.
dotenv.config({ path: new URL("../.env", import.meta.url) });

const requiredKeys = ["PORT", "MONGO_URI", "JWT_SECRET", "CLIENT_URL"];
const missingKeys = requiredKeys.filter((key) => {
  const value = process.env[key];
  return typeof value !== "string" || value.trim() === "";
});

// Fail fast on startup if any required environment variable is missing.
if (missingKeys.length > 0) {
  throw new Error(
    `Missing required environment variable(s): ${missingKeys.join(", ")}`
  );
}

const port = Number.parseInt(process.env.PORT, 10);
if (!Number.isInteger(port) || port <= 0) {
  throw new Error(`Invalid PORT value in .env: "${process.env.PORT}"`);
}

export const env = Object.freeze({
  port,
  mongoUri: process.env.MONGO_URI.trim(),
  jwtSecret: process.env.JWT_SECRET.trim(),
  clientUrl: process.env.CLIENT_URL.trim(),
});
