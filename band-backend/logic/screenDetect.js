// 🧠 Core AI Logic - Screen Usage Detection
// posture + movement + time → decision

const POSTURE_THRESHOLD = 0.3;   // angle change ਤੋਂ ਘੱਟ = same posture
const MOVEMENT_THRESHOLD = 0.5;  // acceleration ਤੋਂ ਘੱਟ = low movement
const TIME_WINDOW_MINUTES = 30;  // 30 min window check

function getMagnitude(x, y, z) {
  return Math.sqrt(x * x + y * y + z * z);
}

function analyzeScreenUsage(recentReadings) {
  if (!recentReadings || recentReadings.length < 2) {
    return { status: "UNKNOWN", confidence: 0, reason: "Not enough data" };
  }

  let lowMovementCount = 0;
  let samePostureCount = 0;

  for (let i = 1; i < recentReadings.length; i++) {
    const prev = recentReadings[i - 1];
    const curr = recentReadings[i];

    // Movement check (acceleration magnitude change)
    const prevMag = getMagnitude(prev.accelX, prev.accelY, prev.accelZ);
    const currMag = getMagnitude(curr.accelX, curr.accelY, curr.accelZ);
    const movementDelta = Math.abs(currMag - prevMag);

    if (movementDelta < MOVEMENT_THRESHOLD) lowMovementCount++;

    // Posture check (gyro angle change)
    const postureDelta =
      Math.abs(curr.gyroX - prev.gyroX) +
      Math.abs(curr.gyroY - prev.gyroY) +
      Math.abs(curr.gyroZ - prev.gyroZ);

    if (postureDelta < POSTURE_THRESHOLD) samePostureCount++;
  }

  const total = recentReadings.length - 1;
  const movementRatio = lowMovementCount / total;   // 1.0 = fully still
  const postureRatio = samePostureCount / total;    // 1.0 = same posture

  // 🔥 Final Decision Logic
  let status, confidence;

  if (postureRatio > 0.8 && movementRatio > 0.8) {
    status = "HIGH";       // ❌ Very likely screen usage
    confidence = Math.round((postureRatio + movementRatio) / 2 * 100);
  } else if (postureRatio > 0.5 && movementRatio > 0.5) {
    status = "MEDIUM";     // ⚠️ Possible screen usage
    confidence = Math.round((postureRatio + movementRatio) / 2 * 100);
  } else {
    status = "LOW";        // ✅ Active, likely not on screen
    confidence = Math.round((1 - (postureRatio + movementRatio) / 2) * 100);
  }

  return {
    status,
    confidence,
    postureRatio: Math.round(postureRatio * 100),
    movementRatio: Math.round(movementRatio * 100),
    reason: `Posture same ${Math.round(postureRatio * 100)}% | Low movement ${Math.round(movementRatio * 100)}%`
  };
}

module.exports = { analyzeScreenUsage, TIME_WINDOW_MINUTES };
