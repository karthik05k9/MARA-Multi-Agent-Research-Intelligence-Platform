import cors from "cors";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import fs from "fs";
import path from "path";
import researchRouter from "./routes/research";

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const researchRequests = new Map<string, RateLimitEntry>();

function researchRateLimit(req: Request, res: Response, next: NextFunction) {
  const windowMs = 15 * 60 * 1_000;
  const configuredLimit = Number(process.env.RESEARCH_RATE_LIMIT ?? 30);
  const limit = Number.isFinite(configuredLimit) ? Math.max(1, configuredLimit) : 30;
  const now = Date.now();
  const key = req.ip || req.socket.remoteAddress || "unknown";
  const current = researchRequests.get(key);
  const entry = !current || current.resetAt <= now
    ? { count: 1, resetAt: now + windowMs }
    : { ...current, count: current.count + 1 };
  researchRequests.set(key, entry);

  res.setHeader("X-RateLimit-Limit", limit);
  res.setHeader("X-RateLimit-Remaining", Math.max(0, limit - entry.count));
  res.setHeader("X-RateLimit-Reset", Math.ceil(entry.resetAt / 1_000));
  if (entry.count > limit) {
    res.setHeader("Retry-After", Math.ceil((entry.resetAt - now) / 1_000));
    res.status(429).json({ error: "Too many research requests. Please try again later." });
    return;
  }

  if (researchRequests.size > 10_000) {
    for (const [storedKey, storedEntry] of researchRequests) {
      if (storedEntry.resetAt <= now) researchRequests.delete(storedKey);
    }
  }
  next();
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: https:",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "frame-ancestors 'none'",
      ].join("; ")
    );
    next();
  });

  const configuredOrigins = (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const developmentOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];
  const distDirectory = path.resolve(process.cwd(), "dist");
  const hasBuiltFrontend = fs.existsSync(path.join(distDirectory, "index.html"));
  const isProduction = process.env.NODE_ENV === "production";

  if (!isProduction) {
    app.use(cors({ origin: developmentOrigins, credentials: false }));
  } else if (configuredOrigins.length) {
    app.use(cors({ origin: configuredOrigins, credentials: false }));
  }

  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ limit: "2mb", extended: true }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "healthy" });
  });

  app.use("/api/research", researchRateLimit);
  app.use("/api", researchRouter);

  if (hasBuiltFrontend) {
    app.use(express.static(distDirectory));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api")) {
        next();
        return;
      }
      res.sendFile(path.join(distDirectory, "index.html"));
    });
  }

  return app;
}
