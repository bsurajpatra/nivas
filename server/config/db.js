/**
 * MongoDB Atlas connection helper for the Nivas backend.
 * Reads the database URI strictly from validated config/env.js (zero fallbacks).
 */
import mongoose from "mongoose";
import { env } from "./env.js";

/**
 * Establishes the MongoDB Atlas connection and exits immediately on failure
 * so the HTTP server never boots without a working database connection.
 */
export async function connectDB() {
  try {
    await mongoose.connect(env.mongoUri);
    console.log("Connected to MongoDB Atlas");
  } catch (err) {
    console.error("MongoDB Atlas connection failed:", err.message);
    process.exit(1);
  }
}

export default connectDB;
