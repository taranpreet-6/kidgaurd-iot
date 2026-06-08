/**
 * Sensor routes — data ingestion, status, history, labeling, patterns,
 *                 sleep analysis, screen time, recommendations
 */
const express = require("express");
const router  = express.Router();
const { body, param, query, validationResult } = require("express-validator");
const { isConnected }  = require("../utils/db");
const SensorData       = require("../models/SensorData");
const { analyzeScreenUsage, TIME_WINDOW_MINUTES } = require("../logic/screenDetect");
const { predictScreenUsage, retrainWithRealData } = require("../logic/mlModel");
const { getSleepSummary, calcScreenTime }         = require("../logic/sleepAnalysis");
const { generateRecommendations, getHealthImpact } = require("../logic/recommendations");

// ── Middleware ────────────────────────────────────────────

function requireDB(req, res, next) {
  if (!isConnected()) {
    return res.status(503).json({
      error: "Service temporarily unavailable — database is reconnecting, please try again in a moment",
    });
  }
  next();
}

function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ error: errors.array()[0].msg });
  next();
}

// ── POST /api/sensor/data ─────────────────────────────────
router.post(
  "/data",
  requireDB,
  [
    body("deviceId").trim().notEmpty().withMessage("deviceId required").isLength({ max: 64 }),
    body("accelX").optional().isFloat({ min: -50,   max: 50   }),
    body("accelY").optional().isFloat({ min: -50,   max: 50   }),
    body("accelZ").optional().isFloat({ min: -50,   max: 50   }),
    body("gyroX").optional().isFloat({ min: -2000, max: 2000 }),
    body("gyroY").optional().isFloat({ min: -2000, max: 2000 }),
    body("gyroZ").optional().isFloat({ min: -2000, max: 2000 }),
    body("heartRate").optional().isFloat({ min: 0, max: 300 }),
    body("spO2").optional().isFloat({ min: 0, max: 100 }),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { deviceId, accelX, accelY, accelZ, gyroX, gyroY, gyroZ, heartRate, spO2 } = req.body;
      await new SensorData({ deviceId, accelX, accelY, accelZ, gyroX, gyroY, gyroZ, heartRate, spO2 }).save();
      res.status(201).json({ success: true });
    } catch (err) {
      next(err);
    }
  }
);

// ── GET /api/sensor/status/:deviceId ─────────────────────
router.get(
  "/status/:deviceId",
  requireDB,
  [param("deviceId").trim().notEmpty().isLength({ max: 64 })],
  validate,
  async (req, res, next) => {
    try {
      const { deviceId } = req.params;

      // Try 30-min window first; if fewer than 2 readings, widen to 24h
      let since = new Date(Date.now() - TIME_WINDOW_MINUTES * 60 * 1000);
      let readings = await SensorData
        .find({ deviceId, timestamp: { $gte: since } })
        .sort({ timestamp: 1 })
        .lean();

      let windowUsed = TIME_WINDOW_MINUTES;
      if (readings.length < 2) {
        since = new Date(Date.now() - 24 * 60 * 60 * 1000);
        readings = await SensorData
          .find({ deviceId, timestamp: { $gte: since } })
          .sort({ timestamp: 1 })
          .lean();
        windowUsed = 24 * 60;
      }

      let result;
      if (readings.length >= 2) {
        const mlResult   = predictScreenUsage(readings);
        const ruleResult = analyzeScreenUsage(readings);
        result = readings.length >= 10 ? mlResult : { ...ruleResult, source: "Rule-based" };
      } else {
        // No data at all — return LOW instead of UNKNOWN so dashboard shows something useful
        result = {
          status: "LOW",
          confidence: 0,
          screen_probability: 0,
          source: "No data yet",
          healthScore: 50,
          patterns: [],
          features: null,
        };
      }

      res.json({
        deviceId,
        screenUsage:   result,
        dataPoints:    readings.length,
        windowMinutes: windowUsed,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ── GET /api/sensor/history/:deviceId ────────────────────
router.get(
  "/history/:deviceId",
  requireDB,
  [
    param("deviceId").trim().notEmpty().isLength({ max: 64 }),
    query("limit").optional().isInt({ min: 1, max: 500 }).toInt(),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { deviceId } = req.params;
      const limit = req.query.limit || 50;
      const data = await SensorData
        .find({ deviceId })
        .sort({ timestamp: -1 })
        .limit(limit)
        .lean();
      res.json({ deviceId, data });
    } catch (err) {
      next(err);
    }
  }
);

// ── POST /api/sensor/label ────────────────────────────────
router.post(
  "/label",
  requireDB,
  [
    body("deviceId").trim().notEmpty(),
    body("actualScreen").isIn([0, 1]).withMessage("actualScreen must be 0 or 1"),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { deviceId, actualScreen } = req.body;
      const latest = await SensorData.findOne({ deviceId }).sort({ timestamp: -1 });
      if (!latest) return res.status(404).json({ error: "No readings found for this device" });
      latest.actualScreen = actualScreen;
      await latest.save();
      res.json({
        success: true,
        message: `Labeled as ${actualScreen === 1 ? "Screen Usage" : "No Screen"}`,
        id: latest._id,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ── GET /api/sensor/patterns/:deviceId ───────────────────
router.get(
  "/patterns/:deviceId",
  requireDB,
  [param("deviceId").trim().notEmpty().isLength({ max: 64 })],
  validate,
  async (req, res, next) => {
    try {
      const { deviceId } = req.params;
      const since    = new Date(Date.now() - 30 * 60 * 1000);
      const readings = await SensorData
        .find({ deviceId, timestamp: { $gte: since } })
        .sort({ timestamp: 1 })
        .lean();
      const result = predictScreenUsage(readings);
      res.json({
        deviceId,
        patterns:    result.patterns || [],
        healthScore: result.healthScore,
        dataPoints:  readings.length,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ── POST /api/sensor/retrain ──────────────────────────────
router.post("/retrain", requireDB, async (req, res, next) => {
  try {
    await retrainWithRealData(SensorData);
    res.json({ success: true, message: "Retrain triggered" });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/sensor/sleep/:deviceId ──────────────────────
// Sleep analysis for last 24 hours
router.get(
  "/sleep/:deviceId",
  requireDB,
  [param("deviceId").trim().notEmpty().isLength({ max: 64 })],
  validate,
  async (req, res, next) => {
    try {
      const { deviceId } = req.params;
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const readings = await SensorData
        .find({ deviceId, timestamp: { $gte: since } })
        .sort({ timestamp: 1 })
        .lean();
      const summary = getSleepSummary(readings);
      res.json({ deviceId, sleep: summary });
    } catch (err) {
      next(err);
    }
  }
);

// ── GET /api/sensor/screentime/:deviceId ─────────────────
// Daily screen time totals
router.get(
  "/screentime/:deviceId",
  requireDB,
  [
    param("deviceId").trim().notEmpty().isLength({ max: 64 }),
    query("hours").optional().isInt({ min: 1, max: 168 }).toInt(),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { deviceId } = req.params;
      const hours = req.query.hours || 24;
      const since = new Date(Date.now() - hours * 60 * 60 * 1000);
      const readings = await SensorData
        .find({ deviceId, timestamp: { $gte: since } })
        .sort({ timestamp: 1 })
        .lean();
      const screenTime = calcScreenTime(readings);

      // Also get ML screen probability for current window
      const recent = readings.slice(-60);
      const mlResult = predictScreenUsage(recent);

      res.json({
        deviceId,
        hours,
        screenTime,
        currentStatus: mlResult.status,
        currentProbability: mlResult.screen_probability,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ── GET /api/sensor/recommendations/:deviceId ────────────
// Personalized AI recommendations
router.get(
  "/recommendations/:deviceId",
  requireDB,
  [param("deviceId").trim().notEmpty().isLength({ max: 64 })],
  validate,
  async (req, res, next) => {
    try {
      const { deviceId } = req.params;
      const childName = req.query.childName || "your child";
      const since24h  = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const since30m  = new Date(Date.now() - 30 * 60 * 1000);

      const [readings24h, readings30m] = await Promise.all([
        SensorData.find({ deviceId, timestamp: { $gte: since24h } }).sort({ timestamp: 1 }).lean(),
        SensorData.find({ deviceId, timestamp: { $gte: since30m } }).sort({ timestamp: 1 }).lean(),
      ]);

      const screenData  = predictScreenUsage(readings30m);
      const sleepData   = getSleepSummary(readings24h);
      const screenTime  = calcScreenTime(readings24h);
      const recs        = generateRecommendations(screenData, sleepData, screenTime, readings30m, childName);
      const impact      = getHealthImpact(screenTime, sleepData);

      res.json({
        deviceId,
        childName,
        recommendations: recs,
        healthImpact:    impact,
        summary: {
          screenTimeMin:  screenTime.totalMin,
          sleepHours:     sleepData.totalSleepHours,
          sleepStatus:    sleepData.status,
          healthScore:    screenData.healthScore,
          screenStatus:   screenData.status,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// ── GET /api/sensor/analytics/:deviceId ──────────────────
// Full analytics: screen time + sleep + health impact + ML
router.get(
  "/analytics/:deviceId",
  requireDB,
  [param("deviceId").trim().notEmpty().isLength({ max: 64 })],
  validate,
  async (req, res, next) => {
    try {
      const { deviceId } = req.params;
      const childName = req.query.childName || "Child";
      const since24h  = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const since30m  = new Date(Date.now() - 30 * 60 * 1000);

      const [readings24h, readings30m] = await Promise.all([
        SensorData.find({ deviceId, timestamp: { $gte: since24h } }).sort({ timestamp: 1 }).lean(),
        SensorData.find({ deviceId, timestamp: { $gte: since30m } }).sort({ timestamp: 1 }).lean(),
      ]);

      const screenData  = predictScreenUsage(readings30m);
      const sleepData   = getSleepSummary(readings24h);
      const screenTime  = calcScreenTime(readings24h);
      const recs        = generateRecommendations(screenData, sleepData, screenTime, readings30m, childName);
      const impact      = getHealthImpact(screenTime, sleepData);

      // Hourly screen risk breakdown
      const hourlyRisk = {};
      readings24h.forEach(r => {
        const h = new Date(r.timestamp).getHours();
        if (!hourlyRisk[h]) hourlyRisk[h] = { hour: h, readings: 0, stillCount: 0 };
        hourlyRisk[h].readings++;
        const gyroMag = Math.sqrt((r.gyroX||0)**2 + (r.gyroY||0)**2 + (r.gyroZ||0)**2);
        if (gyroMag < 0.2) hourlyRisk[h].stillCount++;
      });
      const hourlyData = Object.values(hourlyRisk).map(h => ({
        ...h,
        screenRisk: h.readings > 0 ? Math.round((h.stillCount / h.readings) * 100) : 0,
      })).sort((a, b) => a.hour - b.hour);

      res.json({
        deviceId,
        childName,
        generatedAt:     new Date().toISOString(),
        screenTime,
        sleep:           sleepData,
        currentML:       screenData,
        recommendations: recs,
        healthImpact:    impact,
        hourlyData,
        summary: {
          screenTimeMin:    screenTime.totalMin,
          highRiskMin:      screenTime.highRiskMin,
          sleepHours:       sleepData.totalSleepHours,
          sleepQuality:     sleepData.avgQuality,
          sleepStatus:      sleepData.status,
          healthScore:      screenData.healthScore,
          screenStatus:     screenData.status,
          screenProbability: screenData.screen_probability,
          totalReadings:    readings24h.length,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
