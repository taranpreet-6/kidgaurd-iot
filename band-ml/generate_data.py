"""
Generate training dataset with 7 features + actualScreen label
Features: accel_magnitude, gyro_magnitude, posture_variance,
          duration_minutes, heart_rate, spo2, time_risk
Label: 1 = screen usage, 0 = not
"""
import numpy as np
import pandas as pd

np.random.seed(42)
N = 1000

def generate_samples(n, screen_usage):
    if screen_usage == 1:
        # Screen use: still, low rotation, relaxed HR, long duration, evening
        accel_mag    = np.random.uniform(9.6, 9.95, n)
        gyro_mag     = np.random.uniform(0.0, 0.25, n)
        posture_var  = np.random.uniform(0.0, 0.12, n)
        duration     = np.random.uniform(20, 60, n)
        heart_rate   = np.random.uniform(62, 85, n)
        spo2         = np.random.uniform(96, 99, n)
        time_risk    = np.random.uniform(0.4, 1.0, n)   # evening/night
    else:
        # Active: moving, rotating, elevated HR, short duration, daytime
        accel_mag    = np.random.uniform(7.0, 13.5, n)
        gyro_mag     = np.random.uniform(0.5, 4.0, n)
        posture_var  = np.random.uniform(0.3, 3.0, n)
        duration     = np.random.uniform(1, 15, n)
        heart_rate   = np.random.uniform(88, 130, n)
        spo2         = np.random.uniform(97, 99, n)
        time_risk    = np.random.uniform(0.1, 0.4, n)   # daytime

    labels = np.full(n, screen_usage)
    return np.column_stack([accel_mag, gyro_mag, posture_var, duration, heart_rate, spo2, time_risk, labels])

screen_data = generate_samples(N // 2, 1)
active_data = generate_samples(N // 2, 0)
all_data    = np.vstack([screen_data, active_data])

df = pd.DataFrame(all_data, columns=[
    "accel_magnitude", "gyro_magnitude", "posture_variance",
    "duration_minutes", "heart_rate", "spo2", "time_risk", "screen_usage"
])
df = df.sample(frac=1).reset_index(drop=True)
df.to_csv("sensor_data.csv", index=False)
print(f"✅ Dataset saved: {len(df)} samples")
print(df.head())
