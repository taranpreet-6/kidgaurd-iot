/**
 * KidGuard Band Backend — Production Server
 */
require("dotenv").config();

const express   = require("express");
const cors      = require("cors");
const helmet    = require("helmet");
const morgan    = require("morgan");
const rateLimit = require("express-rate-limit");

const logger              = require("./utils/logger");
const { connectDB, isConnected, getState, closeDB, startBackgroundPoll } = require("./utils/db");
const { notFound, errorHandler }                    = require("./middleware/errorHandler");

// ── 1. Validate required env vars at startup ──────────────
const REQUIRED_ENV = ["MONGO_URI", "JWT_SECRET"];
const missing = REQUIRED_ENV.filter((k) => !process.env[k]);
if (missing.length) {
  logger.error(`Missing required environment variables: ${missing.join(", ")}`);
  logger.error("Create a .env file — see .env.example for reference");
  process.exit(1);
}

if (process.env.JWT_SECRET.length < 32) {
  logger.warn("JWT_SECRET is shorter than 32 characters — use a longer secret in production");
}

// ── 2. Express app setup ──────────────────────────────────
const app  = express();
const PORT = parseInt(process.env.PORT || "5000", 10);

// Security headers
app.use(helmet());

// CORS — only allow listed origins
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim());

app.use(
  cors({
    origin: (origin, cb) => {
      // Allow no-origin requests (ESP32, curl, Postman, same-origin)
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      logger.warn(`CORS blocked request from: ${origin}`);
      cb(new Error(`Origin not allowed: ${origin}`));
    },
    credentials: true,
  })
);

// Body parsing — hard cap at 10kb to prevent payload attacks
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: false, limit: "10kb" }));

// HTTP request logging
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

// ── 3. Rate limiting ──────────────────────────────────────
// Global limiter
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests — please try again later" },
  })
);

// Stricter limiter for auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: "Too many auth attempts — please wait 15 minutes" },
});

// ── 4. Routes ─────────────────────────────────────────────
app.use("/api/auth",   authLimiter, require("./routes/auth"));
app.use("/api/sensor", require("./routes/sensor"));

// ESP32 / Simulator shortcut endpoint
const SensorData = require("./models/SensorData");
app.post("/data", async (req, res, next) => {
  if (!isConnected()) {
    return res.status(503).json({ error: "Database unavailable — data not saved" });
  }
  try {
    const d = req.body;
    // accelZ sanity: ESP32 sends m/s² (~9.8 at rest). Accept both g-units and m/s².
    const accelZ_raw = d.accelZ ?? d.az ?? 9.8;
    // If value looks like g-units (< 3.0 absolute), convert to m/s²
    const accelZ = Math.abs(accelZ_raw) < 3.0 ? accelZ_raw * 9.80665 : accelZ_raw;

    await new SensorData({
      deviceId:  d.deviceId  || d.device_id || "band001",
      accelX:    d.accelX    ?? d.ax  ?? 0,
      accelY:    d.accelY    ?? d.ay  ?? 0,
      accelZ,
      gyroX:     d.gyroX     ?? d.gx  ?? 0,
      gyroY:     d.gyroY     ?? d.gy  ?? 0,
      gyroZ:     d.gyroZ     ?? d.gz  ?? 0,
      heartRate: d.heartRate ?? d.bpm ?? null,
      spO2:      d.spO2      ?? d.spo2 ?? null,
    }).save();
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ── 5. Health check ───────────────────────────────────────
app.get("/", (req, res) => {
  const accept = req.headers.accept || "";
  const data = {
    status: "KidGuard Running",
    env:    process.env.NODE_ENV || "development",
    uptime: `${Math.floor(process.uptime())}s`,
    db:     getState(),
  };

  // Return JSON for API clients (curl, Postman, fetch)
  if (accept.includes("application/json") || accept === "*/*" && req.headers["user-agent"]?.includes("node")) {
    return res.json(data);
  }

  const dbColor  = data.db === "connected" ? "#2ed573" : "#ff4757";
  const dbIcon   = data.db === "connected" ? "✅" : "❌";
  const envColor = data.env === "production" ? "#ffa502" : "#667eea";

  res.setHeader("Content-Type", "text/html");
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>KidGuard — Server Status</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .card {
      background: #fff;
      border-radius: 20px;
      padding: 48px 56px;
      box-shadow: 0 20px 60px rgba(0,0,0,0.2);
      max-width: 480px;
      width: 90%;
      text-align: center;
    }
    .logo { font-size: 52px; margin-bottom: 8px; }
    h1 { font-size: 26px; color: #1a202c; margin-bottom: 4px; }
    .subtitle { color: #718096; font-size: 14px; margin-bottom: 36px; }
    .rows { display: flex; flex-direction: column; gap: 14px; text-align: left; }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: #f7fafc;
      border-radius: 12px;
      padding: 14px 18px;
    }
    .row-label { display: flex; align-items: center; gap: 10px; color: #4a5568; font-size: 14px; font-weight: 500; }
    .row-label .icon { font-size: 20px; }
    .badge {
      font-size: 13px;
      font-weight: 700;
      padding: 4px 12px;
      border-radius: 20px;
      color: #fff;
    }
    .pulse {
      display: inline-block;
      width: 10px; height: 10px;
      border-radius: 50%;
      background: #2ed573;
      margin-right: 6px;
      animation: pulse 1.4s ease-in-out infinite;
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50%       { opacity: 0.5; transform: scale(1.4); }
    }
    .footer { margin-top: 32px; font-size: 12px; color: #a0aec0; }
    .footer a { color: #667eea; text-decoration: none; }
    .footer a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">🩺</div>
    <h1>KidGuard Backend</h1>
    <p class="subtitle">IoT Health Monitoring System</p>

    <div class="rows">
      <div class="row">
        <div class="row-label"><span class="icon">🚀</span> Status</div>
        <span class="badge" style="background:#2ed573;">
          <span class="pulse"></span>${data.status}
        </span>
      </div>
      <div class="row">
        <div class="row-label"><span class="icon">🗄️</span> Database</div>
        <span class="badge" style="background:${dbColor};">${dbIcon} ${data.db}</span>
      </div>
      <div class="row">
        <div class="row-label"><span class="icon">🌍</span> Environment</div>
        <span class="badge" style="background:${envColor};">${data.env}</span>
      </div>
      <div class="row">
        <div class="row-label"><span class="icon">⏱️</span> Uptime</div>
        <span class="badge" style="background:#4a5568;" id="uptime">${data.uptime}</span>
      </div>
    </div>

    <div class="footer">
      API endpoints: <a href="/api/auth">/api/auth</a> · <a href="/api/sensor">/api/sensor</a>
    </div>
  </div>

  <script>
    // Live uptime counter
    let seconds = parseInt("${Math.floor(process.uptime())}");
    const el = document.getElementById("uptime");
    setInterval(() => {
      seconds++;
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;
      el.textContent = h > 0
        ? h + "h " + m + "m " + s + "s"
        : m > 0 ? m + "m " + s + "s" : s + "s";
    }, 1000);
  </script>
</body>
</html>`);
});

// ── 6. Error handlers (must be last) ─────────────────────
app.use(notFound);
app.use(errorHandler);

// ── 7. Start ──────────────────────────────────────────────
async function start() {
  // Connect DB first (with retry), then start HTTP server
  await connectDB();

  const server = app.listen(PORT, () => {
    logger.info("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    logger.info(`  KidGuard Backend started`);
    logger.info(`  URL  → http://localhost:${PORT}`);
    logger.info(`  DB   → ${getState()}`);
    logger.info(`  ENV  → ${process.env.NODE_ENV || "development"}`);
    logger.info("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  });

  // Prevent request timeout buffering — fail fast on slow clients
  server.keepAliveTimeout = 65000;
  server.headersTimeout   = 66000;

  // ML auto-retrain every hour
  const { retrainWithRealData } = require("./logic/mlModel");
  setInterval(() => {
    if (isConnected()) retrainWithRealData(SensorData);
  }, 60 * 60 * 1000);
  logger.info("ML auto-retrain scheduled every 1 hour");

  // Background DB reconnect poll if not connected at startup
  if (!isConnected()) {
    startBackgroundPoll();
  }

  logger.info("ESP32 data mode → ESP32 POSTs to /data every 1s");

  // ── Graceful shutdown ───────────────────────────────────
  const shutdown = async (signal) => {
    logger.info(`${signal} received — shutting down gracefully`);
    server.close(async () => {
      await closeDB();
      logger.info("Shutdown complete");
      process.exit(0);
    });
    // Force exit after 10s if something hangs
    setTimeout(() => {
      logger.error("Forced shutdown after timeout");
      process.exit(1);
    }, 10000).unref();
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT",  () => shutdown("SIGINT"));
}

// ── 8. Safety nets ────────────────────────────────────────
process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled Promise Rejection", { reason: String(reason) });
});

process.on("uncaughtException", (err) => {
  logger.error("Uncaught Exception — shutting down", { message: err.message, stack: err.stack });
  process.exit(1);
});

start();
