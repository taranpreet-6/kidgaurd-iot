/**
 * MongoDB connection manager
 * - Exponential backoff retry on initial connect
 * - Mongoose event listeners for disconnect/reconnect during runtime
 * - Tuned timeouts to prevent API request buffering
 * - Exposes getState() for health checks
 */
const mongoose = require("mongoose");
const logger   = require("./logger");

// ── Connection options ────────────────────────────────────
// bufferCommands: false  → queries fail immediately when DB is down
//                          instead of silently buffering (prevents request hangs)
// serverSelectionTimeoutMS → how long the driver tries to find a server
// socketTimeoutMS          → how long an idle socket stays open
// heartbeatFrequencyMS     → how often the driver pings the server
// maxPoolSize              → max concurrent connections in the pool
const MONGOOSE_OPTS = {
  bufferCommands:            false,
  serverSelectionTimeoutMS:  8000,
  socketTimeoutMS:           30000,
  heartbeatFrequencyMS:      10000,
  maxPoolSize:               10,
  minPoolSize:               2,
  retryWrites:               true,
  retryReads:                true,
};

const MAX_RETRIES    = 6;
const BASE_DELAY_MS  = 1500;
const MAX_DELAY_MS   = 30000;

let retryCount = 0;
let retryTimer  = null;

// ── Mongoose connection events ────────────────────────────
mongoose.connection.on("connected", () => {
  retryCount = 0; // reset on successful connect
  logger.info("MongoDB connected", { host: mongoose.connection.host, db: mongoose.connection.name });
});

mongoose.connection.on("disconnected", () => {
  logger.warn("MongoDB disconnected — will attempt reconnect");
  scheduleReconnect();
});

mongoose.connection.on("error", (err) => {
  logger.error("MongoDB connection error", { message: err.message });
});

mongoose.connection.on("reconnected", () => {
  logger.info("MongoDB reconnected successfully");
});

// ── Reconnect scheduler ───────────────────────────────────
function scheduleReconnect() {
  if (retryTimer) return; // already scheduled
  if (retryCount >= MAX_RETRIES) {
    logger.error("MongoDB max reconnect attempts reached — running without DB");
    return;
  }
  retryCount++;
  const delay = Math.min(BASE_DELAY_MS * 2 ** retryCount, MAX_DELAY_MS);
  logger.info(`Reconnecting to MongoDB in ${(delay / 1000).toFixed(1)}s (attempt ${retryCount}/${MAX_RETRIES})`);
  retryTimer = setTimeout(async () => {
    retryTimer = null;
    try {
      await mongoose.connect(process.env.MONGO_URI, MONGOOSE_OPTS);
    } catch (err) {
      logger.error("Reconnect attempt failed", { message: err.message });
      scheduleReconnect();
    }
  }, delay);
}

// ── Initial connect ───────────────────────────────────────
async function connectDB() {
  logger.info("Connecting to MongoDB Atlas...");
  try {
    await mongoose.connect(process.env.MONGO_URI, MONGOOSE_OPTS);
    // "connected" event fires above
  } catch (err) {
    retryCount++;
    logger.error(`Initial MongoDB connect failed (attempt ${retryCount}/${MAX_RETRIES})`, {
      message: err.message,
    });

    if (err.message.includes("IP") || err.message.includes("whitelist") || err.message.includes("not whitelisted")) {
      logger.error("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
      logger.error("  Atlas IP Whitelist Error — fix this in 30 seconds:");
      logger.error("  1. Go to https://cloud.mongodb.com");
      logger.error("  2. Network Access → Add IP Address");
      logger.error("  3. Add your current IP (or 0.0.0.0/0 for dev only)");
      logger.error("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    }

    if (retryCount < MAX_RETRIES) {
      const delay = Math.min(BASE_DELAY_MS * 2 ** retryCount, MAX_DELAY_MS);
      logger.info(`Retrying in ${(delay / 1000).toFixed(1)}s...`);
      await new Promise((r) => setTimeout(r, delay));
      return connectDB();
    }

    logger.warn("All DB connect attempts exhausted — server will start without DB");
    logger.warn("Auth and sensor routes will return 503 until DB is reachable");
  }
}

// ── State helpers ─────────────────────────────────────────
function isConnected() {
  return mongoose.connection.readyState === 1;
}

function getState() {
  const states = { 0: "disconnected", 1: "connected", 2: "connecting", 3: "disconnecting" };
  return states[mongoose.connection.readyState] || "unknown";
}

async function closeDB() {
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  await mongoose.connection.close();
  logger.info("MongoDB connection closed");
}

// ── Background reconnect poll ─────────────────────────────
// After max retries are exhausted, keep trying every 60s so the
// server automatically recovers when the network/whitelist is fixed
// without needing a restart.
let bgPollTimer = null;
function startBackgroundPoll() {
  if (bgPollTimer) return;
  bgPollTimer = setInterval(async () => {
    if (isConnected()) { clearInterval(bgPollTimer); bgPollTimer = null; return; }
    logger.info("Background DB reconnect attempt...");
    try {
      await mongoose.connect(process.env.MONGO_URI, MONGOOSE_OPTS);
    } catch (err) {
      logger.debug("Background reconnect failed", { message: err.message });
    }
  }, 60 * 1000); // every 60s
  bgPollTimer.unref(); // don't keep process alive just for this
  logger.info("Background DB reconnect poll started (every 60s)");
}

module.exports = { connectDB, isConnected, getState, closeDB, startBackgroundPoll };
