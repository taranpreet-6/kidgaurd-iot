/**
 * Personalized AI Recommendations Engine
 * Generates context-aware, data-driven recommendations based on:
 *   - Screen time patterns
 *   - Sleep quality and duration
 *   - Heart rate trends
 *   - SpO2 levels
 *   - Posture and movement
 *   - Time of day
 *   - Historical patterns
 */

/**
 * Generate personalized recommendations from all health data
 * @param {object} screenData   - from predictScreenUsage()
 * @param {object} sleepData    - from getSleepSummary()
 * @param {object} screenTime   - from calcScreenTime()
 * @param {Array}  readings     - recent sensor readings
 * @param {string} childName    - child's name for personalization
 */
function generateRecommendations(screenData, sleepData, screenTime, readings, childName = "your child") {
  const recs = [];
  const hour = new Date().getHours();
  const name = childName.split(" ")[0]; // first name only

  // ── Screen Time Recommendations ──────────────────────────
  const screenMin = screenTime?.totalMin || 0;
  const screenProb = screenData?.screen_probability || 0;

  if (screenMin > 120) {
    recs.push({
      category:  "screen",
      priority:  "high",
      icon:      "📱",
      title:     "Screen Time Limit Reached",
      message:   `${name} has had ${Math.round(screenMin / 60)}h ${screenMin % 60}m of screen time today. WHO recommends max 1–2 hours for children.`,
      action:    "Schedule a 30-minute outdoor break now",
      impact:    "Reduces eye strain, improves focus and sleep quality",
    });
  } else if (screenMin > 60) {
    recs.push({
      category:  "screen",
      priority:  "medium",
      icon:      "⚠️",
      title:     "Approaching Screen Limit",
      message:   `${name} has used screens for ${screenMin} minutes today.`,
      action:    "Take a 10-minute break every 30 minutes",
      impact:    "Prevents digital eye strain and headaches",
    });
  }

  if (screenProb > 80 && hour >= 20) {
    recs.push({
      category:  "screen",
      priority:  "high",
      icon:      "🌙",
      title:     "Late Night Screen Alert",
      message:   `High screen usage detected at ${hour}:00. Blue light suppresses melatonin by up to 50%.`,
      action:    "Enable Night Mode or stop screen use 1 hour before bed",
      impact:    "Improves sleep onset by 20–30 minutes",
    });
  }

  if (screenProb > 70) {
    recs.push({
      category:  "screen",
      priority:  "medium",
      icon:      "👁️",
      title:     "20-20-20 Eye Rule",
      message:   `${name} has been on screen for a while. Eyes need rest.`,
      action:    "Every 20 minutes: look at something 20 feet away for 20 seconds",
      impact:    "Reduces eye fatigue and prevents myopia progression",
    });
  }

  // ── Sleep Recommendations ─────────────────────────────────
  const sleepHours = sleepData?.totalSleepHours || 0;
  const sleepStatus = sleepData?.status || "NO_DATA";

  if (sleepStatus === "POOR" || (sleepHours > 0 && sleepHours < 6)) {
    recs.push({
      category:  "sleep",
      priority:  "high",
      icon:      "😴",
      title:     "Insufficient Sleep Detected",
      message:   `Only ${sleepHours}h of sleep detected. Children aged 6–12 need 9–11 hours.`,
      action:    "Set a consistent bedtime of 9:00 PM tonight",
      impact:    "Improves memory, mood, immune function and growth",
    });
  }

  if (sleepData?.bedtime) {
    const bedHour = parseInt(sleepData.bedtime.split(":")[0]);
    if (bedHour >= 23 || bedHour <= 2) {
      recs.push({
        category:  "sleep",
        priority:  "high",
        icon:      "🛏️",
        title:     "Very Late Bedtime",
        message:   `${name} went to sleep at ${sleepData.bedtime}. This disrupts circadian rhythm.`,
        action:    "Move bedtime 30 minutes earlier each night until reaching 9–10 PM",
        impact:    "Restores natural sleep cycle within 1–2 weeks",
      });
    }
  }

  if (sleepData?.avgQuality < 50 && sleepData?.avgQuality > 0) {
    recs.push({
      category:  "sleep",
      priority:  "medium",
      icon:      "💤",
      title:     "Poor Sleep Quality",
      message:   `Sleep quality score: ${sleepData.avgQuality}/100. Restless sleep detected.`,
      action:    "Ensure bedroom is dark, cool (18–20°C), and quiet",
      impact:    "Improves deep sleep stages by 15–25%",
    });
  }

  // ── Heart Rate Recommendations ────────────────────────────
  if (readings && readings.length > 0) {
    const hrs = readings.map(r => r.heartRate).filter(h => h > 30 && h < 200);
    if (hrs.length > 0) {
      const avgHR = Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length);
      const maxHR = Math.max(...hrs);
      const minHR = Math.min(...hrs);

      if (avgHR > 100) {
        recs.push({
          category:  "health",
          priority:  "high",
          icon:      "❤️",
          title:     "Elevated Heart Rate",
          message:   `Average HR: ${avgHR} bpm (normal: 60–100). Could indicate stress or anxiety.`,
          action:    "Try 5 minutes of deep breathing: inhale 4s, hold 4s, exhale 6s",
          impact:    "Activates parasympathetic nervous system, reduces HR by 10–15 bpm",
        });
      }

      if (avgHR < 55 && hour >= 8 && hour <= 20) {
        recs.push({
          category:  "health",
          priority:  "medium",
          icon:      "💓",
          title:     "Low Heart Rate During Active Hours",
          message:   `HR of ${avgHR} bpm during daytime may indicate low activity.`,
          action:    "Encourage 20 minutes of moderate physical activity",
          impact:    "Improves cardiovascular health and energy levels",
        });
      }
    }
  }

  // ── SpO2 Recommendations ──────────────────────────────────
  if (readings && readings.length > 0) {
    const spo2s = readings.map(r => r.spO2).filter(s => s > 70 && s <= 100);
    if (spo2s.length > 0) {
      const avgSpO2 = Math.round(spo2s.reduce((a, b) => a + b, 0) / spo2s.length);
      if (avgSpO2 < 95) {
        recs.push({
          category:  "health",
          priority:  "high",
          icon:      "🩸",
          title:     "Low Blood Oxygen",
          message:   `SpO2: ${avgSpO2}% (normal: 95–100%). Low oxygen affects brain function.`,
          action:    "Ensure good ventilation. If persistent, consult a doctor.",
          impact:    "Prevents cognitive impairment and fatigue",
        });
      } else if (avgSpO2 < 97) {
        recs.push({
          category:  "health",
          priority:  "low",
          icon:      "🌬️",
          title:     "SpO2 Slightly Below Optimal",
          message:   `SpO2: ${avgSpO2}%. Optimal is 97–100%.`,
          action:    "Open a window or go outside for fresh air",
          impact:    "Improves oxygen saturation and mental clarity",
        });
      }
    }
  }

  // ── Posture Recommendations ───────────────────────────────
  const patterns = screenData?.patterns || [];
  if (patterns.some(p => p.includes("posture"))) {
    recs.push({
      category:  "posture",
      priority:  "medium",
      icon:      "🧍",
      title:     "Prolonged Same Posture",
      message:   `${name} has been in the same position for 30+ minutes.`,
      action:    "Stand up, stretch, and walk for 5 minutes",
      impact:    "Prevents back pain, improves circulation and focus",
    });
  }

  // ── Activity Recommendations ──────────────────────────────
  const features = screenData?.features;
  if (features && features.gyro_magnitude < 0.15 && screenMin > 90) {
    recs.push({
      category:  "activity",
      priority:  "medium",
      icon:      "🏃",
      title:     "Low Physical Activity",
      message:   `Very little movement detected today. Children need 60 min of activity daily.`,
      action:    "Schedule outdoor play, cycling, or sports after school",
      impact:    "Improves bone density, mental health, and academic performance",
    });
  }

  // ── Positive Reinforcement ────────────────────────────────
  if (screenMin < 60 && sleepHours >= 8) {
    recs.push({
      category:  "positive",
      priority:  "low",
      icon:      "🌟",
      title:     "Excellent Habits Today!",
      message:   `${name} has great screen balance and good sleep. Keep it up!`,
      action:    "Reward healthy habits with non-screen activities",
      impact:    "Reinforces positive behavior patterns",
    });
  }

  // Sort by priority: high → medium → low
  const order = { high: 0, medium: 1, low: 2 };
  recs.sort((a, b) => order[a.priority] - order[b.priority]);

  return recs;
}

/**
 * Generate daily health impact summary
 */
function getHealthImpact(screenTime, sleepData) {
  const screenMin = screenTime?.totalMin || 0;
  const sleepHours = sleepData?.totalSleepHours || 0;

  const impacts = [];

  // Screen time impact on health
  if (screenMin > 180) {
    impacts.push({ area: "Vision",    risk: "HIGH",   detail: "3+ hours increases myopia risk by 30%" });
    impacts.push({ area: "Sleep",     risk: "HIGH",   detail: "Blue light delays sleep onset by 1–2 hours" });
    impacts.push({ area: "Attention", risk: "MEDIUM", detail: "Excessive screen time reduces attention span" });
  } else if (screenMin > 60) {
    impacts.push({ area: "Vision",    risk: "MEDIUM", detail: "Eye strain likely after 1+ hour" });
    impacts.push({ area: "Sleep",     risk: "LOW",    detail: "Moderate impact on sleep quality" });
  } else {
    impacts.push({ area: "Vision",    risk: "LOW",    detail: "Screen time within healthy limits" });
    impacts.push({ area: "Sleep",     risk: "LOW",    detail: "Good screen habits support healthy sleep" });
  }

  // Sleep impact on health
  if (sleepHours < 6 && sleepHours > 0) {
    impacts.push({ area: "Cognition", risk: "HIGH",   detail: "Sleep deprivation impairs memory by 40%" });
    impacts.push({ area: "Immunity",  risk: "HIGH",   detail: "Less than 6h sleep weakens immune response" });
    impacts.push({ area: "Growth",    risk: "MEDIUM", detail: "Growth hormone peaks during deep sleep" });
  } else if (sleepHours >= 8) {
    impacts.push({ area: "Cognition", risk: "LOW",    detail: "Good sleep supports learning and memory" });
    impacts.push({ area: "Growth",    risk: "LOW",    detail: "Adequate sleep supports healthy development" });
  }

  return impacts;
}

module.exports = { generateRecommendations, getHealthImpact };
