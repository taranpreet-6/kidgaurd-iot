/**
 * Centralized error handling middleware
 */
const logger = require("../utils/logger");

// 404 handler — register after all routes
function notFound(req, res, next) {
  const err = new Error(`Not Found — ${req.originalUrl}`);
  err.status = 404;
  next(err);
}

// Mongoose validation / cast errors → 422
function normalizeMongooseError(err) {
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    const e = new Error(messages[0]);
    e.status = 422;
    return e;
  }
  if (err.name === "CastError") {
    const e = new Error(`Invalid value for field: ${err.path}`);
    e.status = 422;
    return e;
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || "field";
    const e = new Error(`${field} already exists`);
    e.status = 409;
    return e;
  }
  return err;
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const normalized = normalizeMongooseError(err);
  const status = normalized.status || normalized.statusCode || 500;
  const isProd = process.env.NODE_ENV === "production";

  if (status >= 500) {
    logger.error(`${req.method} ${req.originalUrl} → ${status}`, {
      message: normalized.message,
      stack: normalized.stack,
    });
  } else if (status >= 400) {
    logger.warn(`${req.method} ${req.originalUrl} → ${status}: ${normalized.message}`);
  }

  res.status(status).json({
    error: normalized.message || "Internal Server Error",
    ...(isProd ? {} : { stack: normalized.stack }),
  });
}

module.exports = { notFound, errorHandler };
