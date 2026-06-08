/**
 * Lightweight structured logger.
 * In production, outputs JSON lines for log aggregators.
 * In development, outputs coloured human-readable lines.
 */

const isProd = process.env.NODE_ENV === "production";

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const COLORS = {
  error: "\x1b[31m", // red
  warn:  "\x1b[33m", // yellow
  info:  "\x1b[36m", // cyan
  debug: "\x1b[90m", // grey
  reset: "\x1b[0m",
};

function log(level, message, meta = {}) {
  if (isProd) {
    // Structured JSON for log aggregators (Datadog, CloudWatch, etc.)
    process.stdout.write(
      JSON.stringify({ ts: new Date().toISOString(), level, message, ...meta }) + "\n"
    );
  } else {
    const c = COLORS[level] || "";
    const ts = new Date().toLocaleTimeString();
    const metaStr = Object.keys(meta).length ? " " + JSON.stringify(meta) : "";
    console.log(`${c}[${ts}] [${level.toUpperCase()}]${COLORS.reset} ${message}${metaStr}`);
  }
}

const logger = {
  error: (msg, meta) => log("error", msg, meta),
  warn:  (msg, meta) => log("warn",  msg, meta),
  info:  (msg, meta) => log("info",  msg, meta),
  debug: (msg, meta) => log("debug", msg, meta),
};

module.exports = logger;
