const mongoose = require("mongoose");

const SensorDataSchema = new mongoose.Schema({
  deviceId:  { type: String, required: true, trim: true, maxlength: 64 },
  // MPU6050 — accelerometer (m/s²) and gyroscope (°/s)
  accelX:    { type: Number, min: -50,   max: 50,   default: 0 },
  accelY:    { type: Number, min: -50,   max: 50,   default: 0 },
  accelZ:    { type: Number, min: -50,   max: 50,   default: 9.8 },
  gyroX:     { type: Number, min: -2000, max: 2000, default: 0 },
  gyroY:     { type: Number, min: -2000, max: 2000, default: 0 },
  gyroZ:     { type: Number, min: -2000, max: 2000, default: 0 },
  // MAX30102 — heart rate (bpm) and blood oxygen (%)
  heartRate: { type: Number, min: 0, max: 300, default: null },
  spO2:      { type: Number, min: 0, max: 100, default: null },
  // ML training label: 1 = screen usage, 0 = not
  actualScreen: { type: Number, enum: [0, 1, null], default: null },
  // Explicit timestamp for ESP32 compatibility and query performance
  timestamp: { type: Date, default: Date.now, index: true },
});

// Compound indexes for common query patterns
SensorDataSchema.index({ deviceId: 1, timestamp: -1 });
SensorDataSchema.index({ actualScreen: 1, timestamp: -1 });

module.exports = mongoose.model("SensorData", SensorDataSchema);
