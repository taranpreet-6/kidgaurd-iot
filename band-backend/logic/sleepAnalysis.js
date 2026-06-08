/**
 * Sleep Analysis Engine
 * Detects sleep periods from sensor data using:
 *   - Very low gyro magnitude (< 0.08) = no movement
 *   - Heart rate in sleep range (40–65 bpm)
 *   - Sustained stillness for 20+ minutes
 *
 * Outputs: sleep duration, quality score, bedtime, wake time, alerts
 */

const SLEEP_GYRO_THRESHOLD = 0.08;   // rad/s — nearly no movement
const SLEEP_HR_MIN         = 40;
const SLEEP_HR_MAX         = 68;
const SLEEP_MIN_DURATION   = 20;     // minutes — minimum to count as sleep
const RECOMMENDED_SLEEP    = 480;    // 8 hours in minutes (children)

/**
 * Detect sleep windows from a sorted array of readings (oldest first)
 * Returns array of { start, end, durationMin, avgHR, quality }
 */
function detectSleepWindows(readings) {
  if (!readings || readings.length < 10) return [];

  const windows = [];
  let sleepStart = null;
  let sleepReadings = [];

  for (let i = 0; i < readings.length; i++) {
    const r = readings[i];
    const gyroMag = Math.sqrt(
      (r.gyroX || 0) ** 2 + (r.gyroY || 0) ** 2 + (r.gyroZ || 0) ** 2
    );
    const hr = r.heartRate || 0;
    const isSleeping =
      gyroMag < SLEEP_GYRO_THRESHOLD &&
      (hr === 0 || (hr >= SLEEP_HR_MIN && hr <= SLEEP_HR_MAX));

    if (isSleeping) {
      if (!sleepStart) {
        sleepStart = new Date(r.timestamp);
        sleepReadings = [];
      }
      sleepReadings.push(r);
    } else {
      if (sleepStart && sleepReadings.length > 0) {
        const sleepEnd = new Date(readings[i - 1]?.timestamp || sleepStart);
        const durationMin = (sleepEnd - sleepStart) / 60000;

        if (durationMin >= SLEEP_MIN_DURATION) {
          const hrs = sleepReadings.map(r => r.heartRate).filter(h => h > 0);
          const avgHR = hrs.length
            ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length)
            : null;

          windows.push({
            start:       sleepStart.toISOString(),
            end:         sleepEnd.toISOString(),
            durationMin: Math.round(durationMin),
            avgHR,
            quality:     calcSleepQuality(durationMin, avgHR),
          });
        }
        sleepStart = null;
        sleepReadings = [];
      }
    }
  }

  // Handle ongoing sleep at end of data
  if (sleepStart && sleepReadings.length > 0) {
    const sleepEnd = new Date(readings[readings.length - 1].timestamp);
    const durationMin = (sleepEnd - sleepStart) / 60000;
    if (durationMin >= SLEEP_MIN_DURATION) {
      const hrs = sleepReadings.map(r => r.heartRate).filter(h => h > 0);
      const avgHR = hrs.length
        ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length)
        : null;
      windows.push({
        start:       sleepStart.toISOString(),
        end:         sleepEnd.toISOString(),
        durationMin: Math.round(durationMin),
        avgHR,
        quality:     calcSleepQuality(durationMin, avgHR),
        ongoing:     true,
      });
    }
  }

  return windows;
}

/**
 * Sleep quality score 0–100
 */
function calcSleepQuality(durationMin, avgHR) {
  let score = 0;

  // Duration score (max 50)
  const durationScore = Math.min(50, (durationMin / RECOMMENDED_SLEEP) * 50);
  score += durationScore;

  // HR score (max 30) — lower resting HR = deeper sleep
  if (avgHR) {
    if (avgHR >= 45 && avgHR <= 58) score += 30;
    else if (avgHR >= 40 && avgHR <= 65) score += 20;
    else score += 10;
  } else {
    score += 15; // no HR data — neutral
  }

  // Continuity bonus (max 20) — longer uninterrupted = better
  if (durationMin >= 360) score += 20;      // 6+ hours
  else if (durationMin >= 240) score += 12; // 4+ hours
  else if (durationMin >= 120) score += 6;  // 2+ hours

  return Math.min(100, Math.round(score));
}

/**
 * Generate sleep summary for last 24 hours
 */
function getSleepSummary(readings) {
  const windows = detectSleepWindows(readings);

  const totalSleepMin = windows.reduce((sum, w) => sum + w.durationMin, 0);
  const avgQuality = windows.length
    ? Math.round(windows.reduce((sum, w) => sum + w.quality, 0) / windows.length)
    : 0;

  const lastSleep = windows[windows.length - 1] || null;
  const bedtime   = lastSleep ? new Date(lastSleep.start) : null;
  const wakeTime  = lastSleep && !lastSleep.ongoing ? new Date(lastSleep.end) : null;

  // Alerts
  const alerts = [];
  const hour = new Date().getHours();

  if (totalSleepMin < 360 && totalSleepMin > 0) {
    alerts.push({
      type:    "warning",
      icon:    "😴",
      message: `Only ${Math.round(totalSleepMin / 60)}h sleep detected — children need 8–10 hours`,
    });
  }
  if (bedtime && bedtime.getHours() >= 23) {
    alerts.push({
      type:    "danger",
      icon:    "🌙",
      message: "Bedtime after 11 PM — this disrupts growth hormone and memory consolidation",
    });
  }
  if (bedtime && bedtime.getHours() >= 22 && bedtime.getHours() < 23) {
    alerts.push({
      type:    "warning",
      icon:    "⏰",
      message: "Late bedtime detected — aim for 9–10 PM for school-age children",
    });
  }
  if (hour >= 22 && totalSleepMin === 0) {
    alerts.push({
      type:    "danger",
      icon:    "📱",
      message: "No sleep detected yet — screen usage at this hour delays melatonin production",
    });
  }

  return {
    windows,
    totalSleepMin,
    totalSleepHours: parseFloat((totalSleepMin / 60).toFixed(1)),
    avgQuality,
    bedtime:   bedtime  ? bedtime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null,
    wakeTime:  wakeTime ? wakeTime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null,
    recommended: RECOMMENDED_SLEEP,
    deficit:   Math.max(0, RECOMMENDED_SLEEP - totalSleepMin),
    alerts,
    status:    totalSleepMin >= 420 ? "GOOD" : totalSleepMin >= 300 ? "FAIR" : totalSleepMin > 0 ? "POOR" : "NO_DATA",
  };
}

/**
 * Calculate daily screen time from readings
 * Returns total minutes of HIGH/MEDIUM screen usage
 */
function calcScreenTime(readings) {
  if (!readings || readings.length < 2) return { totalMin: 0, highRiskMin: 0, sessions: [] };

  // Filter out readings with invalid timestamps
  const valid = readings.filter(r => r.timestamp && new Date(r.timestamp).getFullYear() > 2020);
  if (valid.length < 2) return { totalMin: 0, highRiskMin: 0, sessions: [] };

  const sessions = [];
  let sessionStart = null;
  let sessionReadings = [];
  let lastTimestamp = null;

  for (const r of valid) {
    const ts = new Date(r.timestamp);
    const gap = lastTimestamp ? (ts - lastTimestamp) / 60000 : 0;

    // New session if gap > 5 minutes
    if (gap > 5 && sessionStart && sessionReadings.length >= 2) {
      sessions.push(buildSession(sessionStart, lastTimestamp, sessionReadings));
      sessionStart = ts;
      sessionReadings = [r];
    } else {
      if (!sessionStart) sessionStart = ts;
      sessionReadings.push(r);
    }
    lastTimestamp = ts;
  }

  // Last session — only add if it has meaningful duration (> 30 seconds)
  if (sessionStart && sessionReadings.length >= 2) {
    const dur = (new Date(lastTimestamp) - new Date(sessionStart)) / 60000;
    if (dur >= 0.5) {
      sessions.push(buildSession(sessionStart, lastTimestamp, sessionReadings));
    }
  }

  const totalMin    = sessions.reduce((s, x) => s + x.durationMin, 0);
  const highRiskMin = sessions
    .filter(x => x.screenRisk === "HIGH")
    .reduce((s, x) => s + x.durationMin, 0);

  return { totalMin: Math.round(totalMin), highRiskMin: Math.round(highRiskMin), sessions };
}

function buildSession(start, end, readings) {
  const durationMin = (new Date(end) - new Date(start)) / 60000;
  const gyroMags = readings.map(r =>
    Math.sqrt((r.gyroX || 0) ** 2 + (r.gyroY || 0) ** 2 + (r.gyroZ || 0) ** 2)
  );
  const avgGyro = gyroMags.reduce((a, b) => a + b, 0) / gyroMags.length;
  const screenRisk = avgGyro < 0.2 ? "HIGH" : avgGyro < 0.5 ? "MEDIUM" : "LOW";

  return {
    start:       new Date(start).toISOString(),
    end:         new Date(end).toISOString(),
    durationMin: Math.round(durationMin),
    screenRisk,
  };
}

module.exports = { detectSleepWindows, getSleepSummary, calcScreenTime, calcSleepQuality };
