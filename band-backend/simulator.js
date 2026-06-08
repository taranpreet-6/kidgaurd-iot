const axios = require("axios");

const API       = "http://localhost:5000/data";
const DEVICE_ID = "band001";

let currentMode = "screen";
let tick = 0;

function generateReading(mode) {
  if (mode === "screen") {
    return {
      deviceId:  DEVICE_ID,
      accelX:    parseFloat((0.05 + Math.random() * 0.1).toFixed(4)),
      accelY:    parseFloat((0.03 + Math.random() * 0.1).toFixed(4)),
      accelZ:    parseFloat((9.78 + Math.random() * 0.1).toFixed(4)),
      gyroX:     parseFloat((0.01 + Math.random() * 0.05).toFixed(4)),
      gyroY:     parseFloat((0.01 + Math.random() * 0.05).toFixed(4)),
      gyroZ:     parseFloat((0.01 + Math.random() * 0.05).toFixed(4)),
      heartRate: Math.floor(62 + Math.random() * 18),  // 62-80 bpm relaxed
      spO2:      Math.floor(96 + Math.random() * 3)    // 96-99%
    };
  } else {
    return {
      deviceId:  DEVICE_ID,
      accelX:    parseFloat(((Math.random() - 0.5) * 4).toFixed(4)),
      accelY:    parseFloat(((Math.random() - 0.5) * 4).toFixed(4)),
      accelZ:    parseFloat((9.8 + (Math.random() - 0.5) * 3).toFixed(4)),
      gyroX:     parseFloat(((Math.random() - 0.5) * 2).toFixed(4)),
      gyroY:     parseFloat(((Math.random() - 0.5) * 2).toFixed(4)),
      gyroZ:     parseFloat(((Math.random() - 0.5) * 2).toFixed(4)),
      heartRate: Math.floor(90 + Math.random() * 30),  // 90-120 bpm active
      spO2:      Math.floor(97 + Math.random() * 2)    // 97-99%
    };
  }
}

async function sendReading() {
  tick++;
  if (tick % 40 === 0) {
    currentMode = currentMode === "screen" ? "active" : "screen";
    console.log(`\n🔄 Mode → ${currentMode.toUpperCase()}\n`);
  }

  const data = generateReading(currentMode);
  try {
    await axios.post(API, data);
    const icon = currentMode === "screen" ? "📱" : "🏃";
    console.log(`${icon} [${currentMode}] accelZ=${data.accelZ} HR=${data.heartRate}bpm SpO2=${data.spO2}%`);
  } catch (e) {
    console.error("❌ Backend error:", e.message);
  }
}

console.log("🚀 Simulator started → http://localhost:5000/data");
console.log("📱 SCREEN mode | ❤️ Heart Rate + SpO2 included\n");
setInterval(sendReading, 1000);
