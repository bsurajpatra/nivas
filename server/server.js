/**
 * Nivas backend entry point: configures Express middleware, static uploads, and routes.
 * Relies on config/env.js for validated startup configuration.
 */
import express from "express";
import cors from "cors";
import { env } from "./config/env.js";

// Express app configured strictly from validated environment variables.
const app = express();

app.use(cors({ origin: env.clientUrl }));
app.use(express.json());
app.use("/uploads", express.static("uploads"));

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", service: "nivas-server" });
});

app.listen(env.port, () => {
  console.log(`Nivas server running on port ${env.port}`);
});
