import fs from "node:fs";
import path from "node:path";
import express from "express";
import cookieParser from "cookie-parser";
import publicRoutes from "./routes/public.js";
import authRoutes from "./routes/auth.js";
import dashboardRoutes from "./routes/dashboard.js";
import recordsRoutes from "./routes/records.js";
import followupsRoutes from "./routes/followups.js";
import reportsRoutes from "./routes/reports.js";
import adminManagementRoutes from "./routes/adminManagement.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  // Security headers
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
    if (req.path.startsWith("/admin") || req.path.startsWith("/api")) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    }
    next();
  });

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false, limit: "1mb" }));
  app.use(cookieParser());

  // Healthcheck
  app.get("/api/health", (req, res) => {
    res.json({ ok: true, service: "vtaxi-api" });
  });

  // Public & Admin API routes
  app.use("/api/public", publicRoutes);
  app.use("/api/admin/auth", authRoutes);
  app.use("/api/admin/dashboard", dashboardRoutes);
  app.use("/api/admin/follow-ups", followupsRoutes);
  app.use("/api/admin/reports", reportsRoutes);
  app.use("/api/admin", recordsRoutes);
  app.use("/api/admin", adminManagementRoutes);

  // Unknown API route -> 404 JSON
  app.use("/api", (req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  // Production static build serving (when running production server or --serve-dist)
  const distDir = path.resolve(process.cwd(), "dist");
  const shouldServeStatic =
    (process.env.NODE_ENV === "production" || process.argv.includes("--serve-dist")) &&
    fs.existsSync(distDir);
  if (shouldServeStatic) {
    app.use(
      express.static(distDir, {
        index: "index.html",
        maxAge: "1d",
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        },
      })
    );

    // SPA fallback for client routes (/admin/*, /partner, /driver, etc.)
    app.get("/{*splat}", (req, res) => {
      const cleanRoute = req.path.replace(/^\/+|\/+$/g, "");
      if (cleanRoute && !cleanRoute.startsWith("admin")) {
        const subpageHtml = path.join(distDir, cleanRoute, "index.html");
        if (fs.existsSync(subpageHtml)) {
          return res.sendFile(subpageHtml);
        }
      }
      return res.sendFile(path.join(distDir, "index.html"));
    });
  }

  // Centralized error handler (never leaks stack traces in production)
  app.use((err, req, res, _next) => {
    console.error("[V TAXI API Error]", err);
    const status = err.status || 500;
    const message =
      status < 500
        ? err.message
        : process.env.NODE_ENV === "production"
        ? "An internal server error occurred."
        : err.message || "Internal server error";
    res.status(status).json({ error: message });
  });

  return app;
}
