"""
Flask Prediction API — 7 features
POST /predict  → screen usage prediction
GET  /health   → status check
GET  /summary  → model info
"""
from flask import Flask, request, jsonify
from flask_cors import CORS
import pickle, math, json
import numpy as np

app = Flask(__name__)
CORS(app)

# ── Load model + scaler ────────────────────────────────────
import os
model, scaler = None, None
if os.path.exists("model.pkl") and os.path.exists("scaler.pkl"):
    with open("model.pkl",  "rb") as f: model  = pickle.load(f)
    with open("scaler.pkl", "rb") as f: scaler = pickle.load(f)
    print("✅ Model loaded successfully")
else:
    print("⚠️ model.pkl/scaler.pkl not found — run train_model.py first")

FEATURES = ["accel_magnitude", "gyro_magnitude", "posture_variance",
            "duration_minutes", "heart_rate", "spo2", "time_risk"]

def compute_features(readings):
    accel_mags, gyro_mags, hrs, spo2s = [], [], [], []
    for r in readings:
        accel_mags.append(math.sqrt(r.get("accelX",0)**2 + r.get("accelY",0)**2 + r.get("accelZ",9.8)**2))
        gyro_mags.append(math.sqrt(r.get("gyroX",0)**2  + r.get("gyroY",0)**2  + r.get("gyroZ",0)**2))
        if r.get("heartRate"): hrs.append(r["heartRate"])
        if r.get("spO2"):      spo2s.append(r["spO2"])

    hour      = __import__("datetime").datetime.now().hour
    time_risk = 1.0 if hour >= 20 else 0.3 if hour <= 9 else 0.5

    return [
        float(np.mean(accel_mags)),
        float(np.mean(gyro_mags)),
        float(np.var(gyro_mags)),
        len(readings) / 2.0,
        float(np.mean(hrs))   if hrs   else 75.0,
        float(np.mean(spo2s)) if spo2s else 98.0,
        time_risk
    ]

def detect_patterns(readings, screen_prob):
    alerts = []
    hour   = __import__("datetime").datetime.now().hour
    if len(readings) >= 60:
        gyro_mags = [math.sqrt(r.get("gyroX",0)**2+r.get("gyroY",0)**2+r.get("gyroZ",0)**2) for r in readings]
        if np.mean(gyro_mags) < 0.2:
            alerts.append("⚠️ Same posture for 30+ minutes — take a break!")
    if hour >= 22 and screen_prob > 50: alerts.append("🌙 Late night screen usage — bad habit!")
    elif hour >= 20 and screen_prob > 70: alerts.append("😴 Reduce screen time before sleep")
    return alerts

@app.route("/predict", methods=["POST"])
def predict():
    if model is None or scaler is None:
        return jsonify({"error": "Model not trained yet. Run train_model.py first."}), 503
    data     = request.json or {}
    readings = data.get("readings", [])
    if len(readings) < 2:
        return jsonify({"error": "Need at least 2 readings"}), 400

    features        = compute_features(readings)
    features_scaled = scaler.transform([features])

    pred       = model.predict(features_scaled)[0]
    proba      = model.predict_proba(features_scaled)[0]
    screen_prob = round(float(proba[1]) * 100, 1)
    confidence  = round(float(max(proba)) * 100, 1)
    status      = "HIGH" if screen_prob >= 70 else "MEDIUM" if screen_prob >= 40 else "LOW"

    # Health score
    hrs   = [r["heartRate"] for r in readings if r.get("heartRate")]
    spo2s = [r["spO2"]      for r in readings if r.get("spO2")]
    avg_hr   = float(np.mean(hrs))   if hrs   else 75
    avg_spo2 = float(np.mean(spo2s)) if spo2s else 98
    hr_score   = 25 if 60 <= avg_hr <= 100 else 15 if avg_hr < 60 else 10
    spo2_score = 25 if avg_spo2 >= 97 else 18 if avg_spo2 >= 95 else 10
    move_score = 25 if features[1] > 0.3 else 15 if features[1] > 0.1 else 8
    scr_score  = 25 if screen_prob < 30 else 15 if screen_prob < 60 else 5
    health_score = min(100, hr_score + spo2_score + move_score + scr_score)

    patterns = detect_patterns(readings, screen_prob)

    return jsonify({
        "screen_usage_predicted": bool(pred),
        "status":           status,
        "screen_probability": screen_prob,
        "confidence":       confidence,
        "healthScore":      health_score,
        "patterns":         patterns,
        "timeAlert":        patterns[0] if patterns else None,
        "source":           "Python ML API (sklearn)",
        "features": dict(zip(FEATURES, [round(f, 3) for f in features]))
    })

@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ML API running ✅", "model": str(type(model).__name__)})

@app.route("/summary", methods=["GET"])
def summary():
    try:
        with open("model_summary.json") as f:
            return jsonify(json.load(f))
    except:
        return jsonify({"error": "model_summary.json not found — run train_model.py first"})

if __name__ == "__main__":
    print("🚀 ML Prediction API → http://localhost:5001")
    app.run(port=5001, debug=False)
