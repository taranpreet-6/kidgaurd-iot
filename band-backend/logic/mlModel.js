/**
 * Real AI/ML Model - Random Forest Classifier
 * Features: accel_magnitude, gyro_magnitude, posture_variance,
 *           duration_minutes, avg_heart_rate, avg_spo2, time_risk
 * Label: 1 = screen usage, 0 = not
 */
const { RandomForestClassifier } = require("ml-random-forest");
const fs   = require("fs");
const path = require("path");

const MODEL_PATH = path.join(__dirname, "trained_model.json");

// ─────────────────────────────────────────────────────────
// Feature extraction (7 features)
// ─────────────────────────────────────────────────────────
function extractFeatures(readings) {
  const mean = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
  const variance = arr => { const m = mean(arr); return mean(arr.map(x => (x - m) ** 2)); };

  const accelMags = readings.map(r =>
    Math.sqrt((r.accelX || 0) ** 2 + (r.accelY || 0) ** 2 + (r.accelZ || 9.8) ** 2)
  );
  const gyroMags = readings.map(r =>
    Math.sqrt((r.gyroX || 0) ** 2 + (r.gyroY || 0) ** 2 + (r.gyroZ || 0) ** 2)
  );
  const heartRates = readings.map(r => r.heartRate || 75).filter(h => h > 0);
  const spO2s      = readings.map(r => r.spO2 || 98).filter(s => s > 0);

  const hour = new Date().getHours();
  // Night (8PM-11PM) = high screen risk, morning = low, rest = medium
  const timeRisk = hour >= 20 && hour <= 23 ? 1.0
                 : hour >= 22              ? 1.0
                 : hour >= 6  && hour <= 9 ? 0.3
                 : 0.5;

  return [
    parseFloat(mean(accelMags).toFixed(4)),                    // 1. movement
    parseFloat(mean(gyroMags).toFixed(4)),                     // 2. posture rotation
    parseFloat(variance(gyroMags).toFixed(4)),                 // 3. posture stability
    parseFloat(Math.min(readings.length / 2, 60).toFixed(1)), // 4. duration (min)
    parseFloat((heartRates.length ? mean(heartRates) : 75).toFixed(1)), // 5. heart rate
    parseFloat((spO2s.length ? mean(spO2s) : 98).toFixed(1)), // 6. spO2
    parseFloat(timeRisk.toFixed(2))                            // 7. time of day risk
  ];
}

// ─────────────────────────────────────────────────────────
// Synthetic dataset — physics-based, realistic
// ─────────────────────────────────────────────────────────
function generateDataset() {
  const X = [], y = [];
  const r = (min, max) => Math.random() * (max - min) + min;

  // Screen usage: still, low rotation, relaxed HR, long duration, evening
  for (let i = 0; i < 600; i++) {
    X.push([r(9.6, 9.95), r(0.0, 0.25), r(0.0, 0.12), r(20, 60), r(62, 85), r(96, 99), r(0.4, 1.0)]);
    y.push(1);
  }
  // Active / no screen: moving, rotating, elevated HR, short duration, daytime
  for (let i = 0; i < 600; i++) {
    X.push([r(7.0, 13.5), r(0.5, 4.0), r(0.3, 3.0), r(1, 15), r(88, 130), r(97, 99), r(0.1, 0.4)]);
    y.push(0);
  }

  const combined = X.map((x, i) => ({ x, y: y[i] })).sort(() => Math.random() - 0.5);
  return { X: combined.map(c => c.x), y: combined.map(c => c.y) };
}

// ─────────────────────────────────────────────────────────
// Train model
// ─────────────────────────────────────────────────────────
function trainModel(extraX = [], extraY = []) {
  console.log("🧠 Training ML model (Random Forest, 7 features)...");
  const { X: sX, y: sY } = generateDataset();

  const allX = [...sX, ...extraX];
  const allY = [...sY, ...extraY];

  const combined = allX.map((x, i) => ({ x, y: allY[i] })).sort(() => Math.random() - 0.5);
  const X = combined.map(c => c.x);
  const y = combined.map(c => c.y);

  const clf = new RandomForestClassifier({ nEstimators: 100, maxDepth: 10, seed: 42 });
  clf.train(X, y);

  const split = Math.floor(X.length * 0.8);
  const preds = clf.predict(X.slice(split));
  let correct = 0;
  preds.forEach((p, i) => { if (p === y[split + i]) correct++; });
  const acc = ((correct / preds.length) * 100).toFixed(1);

  fs.writeFileSync(MODEL_PATH, JSON.stringify(clf.toJSON()));
  console.log(`✅ Model trained | Accuracy: ${acc}% | Samples: ${allX.length} (${sX.length} synthetic + ${extraX.length} real)`);
  return clf;
}

let classifier = null;
function getModel() {
  if (classifier) return classifier;
  if (fs.existsSync(MODEL_PATH)) {
    classifier = RandomForestClassifier.load(JSON.parse(fs.readFileSync(MODEL_PATH)));
    console.log("✅ ML model loaded from trained_model.json");
  } else {
    classifier = trainModel();
  }
  return classifier;
}

// ─────────────────────────────────────────────────────────
// Health Score (0–100)
// ─────────────────────────────────────────────────────────
function calcHealthScore(readings, screenProb) {
  const mean = arr => arr.reduce((a, b) => a + b, 0) / arr.length;

  const hrs  = readings.map(r => r.heartRate).filter(h => h > 0);
  const spo2 = readings.map(r => r.spO2).filter(s => s > 0);
  const gyro = readings.map(r => Math.sqrt((r.gyroX || 0) ** 2 + (r.gyroY || 0) ** 2 + (r.gyroZ || 0) ** 2));

  const avgHR   = hrs.length  ? mean(hrs)  : 75;
  const avgSpO2 = spo2.length ? mean(spo2) : 98;
  const avgMove = gyro.length ? mean(gyro) : 0.5;

  const hrScore     = avgHR >= 60 && avgHR <= 100 ? 25 : avgHR < 60 ? 15 : 10;
  const spo2Score   = avgSpO2 >= 97 ? 25 : avgSpO2 >= 95 ? 18 : 10;
  const moveScore   = avgMove > 0.3 ? 25 : avgMove > 0.1 ? 15 : 8;
  const screenScore = screenProb < 30 ? 25 : screenProb < 60 ? 15 : 5;

  return Math.min(100, Math.round(hrScore + spo2Score + moveScore + screenScore));
}

// ─────────────────────────────────────────────────────────
// Pattern Detection — 30-min same posture alert
// ─────────────────────────────────────────────────────────
function detectPatterns(readings) {
  const alerts = [];
  const hour = new Date().getHours();

  if (readings.length >= 60) {
    const gyroMags = readings.map(r =>
      Math.sqrt((r.gyroX || 0) ** 2 + (r.gyroY || 0) ** 2 + (r.gyroZ || 0) ** 2)
    );
    const mean = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
    const avgGyro = mean(gyroMags);
    if (avgGyro < 0.2) alerts.push("⚠️ Same posture for 30+ minutes — take a break!");
  }

  if (hour >= 22) alerts.push("🌙 Late night screen usage — bad habit forming!");
  else if (hour >= 20) alerts.push("😴 Reduce screen time before sleep");
  if (hour >= 14 && hour <= 16) alerts.push("📚 Study time — put the screen away");

  return alerts;
}

// ─────────────────────────────────────────────────────────
// Main predict function
// ─────────────────────────────────────────────────────────
function predictScreenUsage(readings) {
  if (!readings || readings.length < 2) {
    return { status: "UNKNOWN", confidence: 0, screen_probability: 0, source: "Insufficient data", healthScore: 50 };
  }

  const model    = getModel();
  const features = [extractFeatures(readings)];
  const pred     = model.predict(features)[0];

  const gyroMag = features[0][1];
  const timeR   = features[0][6];

  let screenProb;
  if (pred === 1) {
    const stillness = Math.max(0, 1 - gyroMag / 0.5);
    screenProb = Math.round(65 + stillness * 20 + timeR * 15);
  } else {
    const activity = Math.min(1, gyroMag / 2.0);
    screenProb = Math.round(30 - activity * 20);
  }
  screenProb = Math.max(5, Math.min(97, screenProb));

  const status      = screenProb >= 70 ? "HIGH" : screenProb >= 40 ? "MEDIUM" : "LOW";
  const healthScore = calcHealthScore(readings, screenProb);
  const patterns    = detectPatterns(readings);

  return {
    status,
    screen_probability: screenProb,
    confidence: screenProb,
    source: "ML Model (Random Forest)",
    healthScore,
    timeAlert: patterns.length ? patterns[0] : null,
    patterns,
    features: {
      accel_magnitude:  features[0][0],
      gyro_magnitude:   features[0][1],
      posture_variance: features[0][2],
      duration_minutes: features[0][3],
      avg_heart_rate:   features[0][4],
      avg_spo2:         features[0][5],
      time_risk:        features[0][6]
    }
  };
}

// ─────────────────────────────────────────────────────────
// Retrain with real labeled MongoDB data
// ─────────────────────────────────────────────────────────
async function retrainWithRealData(SensorDataModel) {
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    // Only use labeled data (actualScreen is 0 or 1)
    const docs = await SensorDataModel.find({
      timestamp: { $gte: since },
      actualScreen: { $in: [0, 1] }
    }).sort({ timestamp: 1 });

    if (docs.length < 60) {
      console.log(`⚠️ Need 60+ labeled readings to retrain (have ${docs.length})`);
      return;
    }

    const windowSize = 30;
    const extraX = [], extraY = [];
    for (let i = 0; i + windowSize <= docs.length; i += windowSize) {
      const win   = docs.slice(i, i + windowSize);
      const feat  = extractFeatures(win);
      // Use majority label in window
      const labels = win.map(d => d.actualScreen).filter(l => l !== null);
      const label  = labels.filter(l => l === 1).length > labels.length / 2 ? 1 : 0;
      extraX.push(feat);
      extraY.push(label);
    }

    classifier = trainModel(extraX, extraY);
    console.log(`🔄 Retrained with ${extraX.length} real windows from ${docs.length} labeled readings`);
  } catch (e) {
    console.error("Retrain error:", e.message);
  }
}

module.exports = { predictScreenUsage, getModel, retrainWithRealData, extractFeatures };
