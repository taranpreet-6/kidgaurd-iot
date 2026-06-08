"""
Hardware Simulator - ਤੁਹਾਡੇ existing Python simulator ਦਾ updated version
ਹੁਣ ਇਹ Node.js backend ਤੇ data ਭੇਜਦਾ ਹੈ
"""
from flask import Flask, request
import requests
import random
import math
import threading
import time

app = Flask(__name__)

# ✅ ਸਾਡਾ Node.js backend
NODE_BACKEND = "http://localhost:5000/data"

mode = "screen"   # "screen" or "active"
tick = 0

def generate_reading(m):
    if m == "screen":
        return {
            "deviceId": "band001",
            "ax": round(random.uniform(0.02, 0.12), 4),
            "ay": round(random.uniform(0.01, 0.10), 4),
            "az": round(random.uniform(9.75, 9.92), 4),
            "gx": round(random.uniform(0.01, 0.08), 4),
            "gy": round(random.uniform(0.01, 0.06), 4),
            "gz": round(random.uniform(0.01, 0.05), 4),
        }
    else:
        return {
            "deviceId": "band001",
            "ax": round(random.uniform(-2.0, 2.0), 4),
            "ay": round(random.uniform(-2.0, 2.0), 4),
            "az": round(random.uniform(7.5, 12.0), 4),
            "gx": round(random.uniform(-1.5, 1.5), 4),
            "gy": round(random.uniform(-1.5, 1.5), 4),
            "gz": round(random.uniform(-1.5, 1.5), 4),
        }

def auto_send():
    """Background thread - ਹਰ 1 second ਵਿੱਚ data send ਕਰਦਾ"""
    global mode, tick
    while True:
        tick += 1
        if tick % 40 == 0:
            mode = "active" if mode == "screen" else "screen"
            print(f"\n🔄 Mode → {mode.upper()}\n")

        data = generate_reading(mode)
        try:
            r = requests.post(NODE_BACKEND, json=data, timeout=2)
            icon = "📱" if mode == "screen" else "🏃"
            print(f"{icon} [{mode}] az={data['az']} gx={data['gx']} → {r.text}")
        except Exception as e:
            print(f"❌ Cannot reach backend: {e}")
        time.sleep(1)

# ✅ /data route - ਜੇ ESP32 ਜਾਂ ਕੋਈ hardware ਇੱਥੇ POST ਕਰੇ
# ਇਹ data ਅੱਗੇ Node.js backend ਨੂੰ forward ਕਰਦਾ ਹੈ
@app.route('/data', methods=['POST'])
def receive_from_hardware():
    data = request.json
    print("📡 Hardware sent:", data)
    try:
        requests.post(NODE_BACKEND, json=data, timeout=2)
    except:
        pass
    return "OK"

if __name__ == "__main__":
    print("🚀 Hardware Simulator started")
    print(f"📤 Sending to: {NODE_BACKEND}")
    print("📱 Starting in SCREEN mode (switches every 40s)\n")

    # Start auto-sending in background
    t = threading.Thread(target=auto_send, daemon=True)
    t.start()

    # Flask for receiving hardware data (optional)
    app.run(host='0.0.0.0', port=5050)
