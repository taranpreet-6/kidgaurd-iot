"""
ML Model Training — 7 features
Trains: Random Forest, Decision Tree, Logistic Regression
Saves best model + scaler
"""
import pandas as pd
import numpy as np
import pickle
import json
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import accuracy_score, classification_report

FEATURES = ["accel_magnitude", "gyro_magnitude", "posture_variance",
            "duration_minutes", "heart_rate", "spo2", "time_risk"]

# ── Generate + Load Data ───────────────────────────────────
import subprocess, sys
subprocess.run([sys.executable, "generate_data.py"], check=True)

df = pd.read_csv("sensor_data.csv")
X  = df[FEATURES]
y  = df["screen_usage"]

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

scaler       = StandardScaler()
X_train_sc   = scaler.fit_transform(X_train)
X_test_sc    = scaler.transform(X_test)

# ── Train 3 Models ─────────────────────────────────────────
models = {
    "Random Forest":       RandomForestClassifier(n_estimators=100, random_state=42),
    "Decision Tree":       DecisionTreeClassifier(max_depth=5, random_state=42),
    "Logistic Regression": LogisticRegression(max_iter=1000, random_state=42),
}

results   = {}
best_acc  = 0
best_name = ""
best_model = None

for name, model in models.items():
    use_scaled = name == "Logistic Regression"
    model.fit(X_train_sc if use_scaled else X_train,
              y_train)
    preds = model.predict(X_test_sc if use_scaled else X_test)
    acc   = accuracy_score(y_test, preds)
    results[name] = round(acc * 100, 2)

    print(f"\n{'='*45}")
    print(f"Model: {name}  |  Accuracy: {acc*100:.2f}%")
    print(classification_report(y_test, preds, target_names=["No Screen", "Screen"]))

    if acc > best_acc:
        best_acc   = acc
        best_name  = name
        best_model = model

# ── Save Best Model + Scaler ───────────────────────────────
with open("model.pkl",  "wb") as f: pickle.dump(best_model, f)
with open("scaler.pkl", "wb") as f: pickle.dump(scaler, f)

importance = {}
if best_name == "Random Forest":
    importance = dict(zip(FEATURES, best_model.feature_importances_.round(4).tolist()))

summary = {
    "best_model":        best_name,
    "accuracy":          round(best_acc * 100, 2),
    "features":          FEATURES,
    "all_models":        results,
    "feature_importance": importance
}
with open("model_summary.json", "w") as f:
    json.dump(summary, f, indent=2)

print(f"\n🏆 Best Model: {best_name} ({best_acc*100:.2f}%)")
print("✅ model.pkl + scaler.pkl + model_summary.json saved")
