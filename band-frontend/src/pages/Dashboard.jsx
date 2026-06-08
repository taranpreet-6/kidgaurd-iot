import { useState, useEffect, useCallback } from "react";
import api from "../api.js";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from "recharts";
import Reports  from "./Reports.jsx";
import Settings from "./Settings.jsx";
import "./Dashboard.css";

const DEVICE = "band001";

const STATUS_CONFIG = {
  HIGH:    { color: "#ff4757", bg: "#fff0f0", icon: "📱", label: "High Screen Usage",  tip: "Take a break now!" },
  MEDIUM:  { color: "#ffa502", bg: "#fff8ee", icon: "⚠️", label: "Moderate Usage",     tip: "Monitor closely" },
  LOW:     { color: "#2ed573", bg: "#f0fff4", icon: "✅", label: "Active & Healthy",    tip: "Great activity!" },
  UNKNOWN: { color: "#a0aec0", bg: "#f7fafc", icon: "📡", label: "Collecting Data…",   tip: "Band is connecting, please wait" },
};

const NAV = [
  { id: "dashboard", icon: "📊", label: "Dashboard" },
  { id: "reports",   icon: "📈", label: "Reports"   },
  { id: "settings",  icon: "⚙️", label: "Settings"  },
];

export default function Dashboard({ user, onLogout }) {
  const [activePage, setActivePage] = useState("dashboard");
  const [status,     setStatus]     = useState(null);
  const [history,    setHistory]    = useState([]);
  const [time,       setTime]       = useState(new Date());
  const [loading,    setLoading]    = useState(true);
  const [connError,  setConnError]  = useState(false);
  const [currentUser, setCurrentUser] = useState(user);

  // Handle profile updates from Settings
  const handleUserUpdate = (updated) => {
    setCurrentUser(updated);
  };

  const fetchData = useCallback(async () => {
    try {
      const [s, h] = await Promise.all([
        api.get(`/api/sensor/status/${DEVICE}`),
        api.get(`/api/sensor/history/${DEVICE}?limit=20`),
      ]);
      setStatus(s.data);
      setHistory(h.data.data.slice().reverse());
      setConnError(false);
    } catch {
      setConnError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const poll  = setInterval(fetchData, 8000);
    const clock = setInterval(() => setTime(new Date()), 1000);
    return () => { clearInterval(poll); clearInterval(clock); };
  }, [fetchData]);

  const s           = status?.screenUsage?.status || "UNKNOWN";
  const cfg         = STATUS_CONFIG[s];
  const prob        = status?.screenUsage?.screen_probability ?? 0;
  const pts         = status?.dataPoints ?? 0;
  const healthScore = status?.screenUsage?.healthScore ?? 0;
  const timeAlert   = status?.screenUsage?.timeAlert ?? null;
  const lastReading = history[history.length - 1];

  const chartData = history.map((d) => ({
    t:      new Date(d.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    accelZ: parseFloat((d.accelZ ?? 0).toFixed(2)),
    gyroX:  parseFloat((d.gyroX  ?? 0).toFixed(3)),
  }));

  const greeting = time.getHours() < 12 ? "Morning" : time.getHours() < 17 ? "Afternoon" : "Evening";
  return (
    <div className="dash">
      <aside className="sidebar">
        <div className="brand">🩺 KidGuard</div>
        <nav>
          {NAV.map((n) => (
            <div
              key={n.id}
              className={`nav-item ${activePage === n.id ? "active" : ""}`}
              onClick={() => setActivePage(n.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && setActivePage(n.id)}
            >
              {n.icon} {n.label}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="user-info">
            <div className="avatar">{currentUser.name[0].toUpperCase()}</div>
            <div>
              <p className="uname">{currentUser.name}</p>
              <p className="uemail">{currentUser.email}</p>
            </div>
          </div>
          <button className="logout-btn" onClick={onLogout}>Logout</button>
        </div>
      </aside>

      <main className="main">
        <div className="topbar">
          <div>
            <h2>Good {greeting}, {currentUser.name} 👋</h2>
            <p>Monitoring <strong>{currentUser.childName}</strong> · {time.toLocaleTimeString()}</p>
          </div>
          <div className={`live-badge ${connError ? "offline" : ""}`}>
            {connError ? "🔴 Offline" : "🟢 Live"}
          </div>
        </div>

        {connError && (
          <div className="conn-error-banner">
            ⚠️ Cannot reach the server. Check that the backend is running.{" "}
            <button onClick={fetchData}>Retry</button>
          </div>
        )}

        {activePage === "reports"  && <Reports  childName={currentUser.childName} user={currentUser} />}
        {activePage === "settings" && <Settings user={currentUser} onLogout={onLogout} onUserUpdate={handleUserUpdate} />}

        {activePage === "dashboard" && (
          <>
            {timeAlert && <div className="time-alert"><span>{timeAlert}</span></div>}

            {loading ? (
              <div className="skeleton-grid">
                {[...Array(5)].map((_, i) => <div key={i} className="skeleton skeleton-card" />)}
              </div>
            ) : (
              <>
                <div className="cards">
                  <div className="card" style={{ borderTop: `4px solid ${cfg.color}`, background: cfg.bg }}>
                    <div className="card-icon">{cfg.icon}</div>
                    <div>
                      <p className="card-label">Screen Status</p>
                      <h3 style={{ color: cfg.color }}>{cfg.label}</h3>
                      <p className="card-tip">{cfg.tip}</p>
                    </div>
                  </div>

                  <div className="card">
                    <div className="card-icon">🎯</div>
                    <div>
                      <p className="card-label">Screen Probability</p>
                      <h3>{prob}%</h3>
                      <div className="mini-bar">
                        <div style={{ width: `${prob}%`, background: cfg.color }} />
                      </div>
                    </div>
                  </div>

                  <div className="card">
                    <div className="card-icon">📡</div>
                    <div>
                      <p className="card-label">Data Points</p>
                      <h3>{pts}</h3>
                      <p className="card-tip">Last 30 minutes</p>
                    </div>
                  </div>

                  <div className="card">
                    <div className="card-icon">❤️</div>
                    <div>
                      <p className="card-label">Heart Rate</p>
                      <h3 style={{ color: "#ff4757" }}>
                        {lastReading?.heartRate ? `${lastReading.heartRate} bpm` : "-- bpm"}
                      </h3>
                      <p className="card-tip">MAX30102</p>
                    </div>
                  </div>

                  <div className="card">
                    <div className="card-icon">🩸</div>
                    <div>
                      <p className="card-label">SpO2</p>
                      <h3 style={{ color: "#2ed573" }}>
                        {lastReading?.spO2 ? `${lastReading.spO2}%` : "--%"}
                      </h3>
                      <p className="card-tip">Blood Oxygen</p>
                    </div>
                  </div>
                </div>

                <div className="health-score-box">
                  <div className="hs-left">
                    <h3>🏥 Child Health Score</h3>
                    <p>Based on movement + heart rate + screen usage + SpO2</p>
                  </div>
                  <div className="hs-right">
                    <div className="hs-circle" style={{
                      background: `conic-gradient(${healthScore > 70 ? "#2ed573" : healthScore > 40 ? "#ffa502" : "#ff4757"} ${healthScore * 3.6}deg, #f0f0f0 0deg)`,
                    }}>
                      <div className="hs-inner">
                        <span>{healthScore}</span>
                        <small>/100</small>
                      </div>
                    </div>
                    <p style={{ color: healthScore > 70 ? "#2ed573" : healthScore > 40 ? "#ffa502" : "#ff4757", fontWeight: 700 }}>
                      {healthScore > 70 ? "Healthy ✅" : healthScore > 40 ? "Moderate ⚠️" : "At Risk ❌"}
                    </p>
                  </div>
                </div>

                {status?.screenUsage?.features && (
                  <div className="ml-box">
                    <h3>🤖 ML Model — Real AI Feature Analysis</h3>
                    <p className="chart-sub">Random Forest analyzing 7 features in real-time</p>
                    <div className="ml-features">
                      {[
                        { label: "Accel Magnitude",  val: status.screenUsage.features.accel_magnitude,  unit: "m/s²", icon: "📳", max: 15,  tag: (v) => v > 9.5 && v < 10.2 ? "Still" : "Moving" },
                        { label: "Gyro Magnitude",   val: status.screenUsage.features.gyro_magnitude,   unit: "°/s",  icon: "🔄", max: 4,   tag: (v) => v < 0.3 ? "Same posture" : "Rotating" },
                        { label: "Posture Variance", val: status.screenUsage.features.posture_variance, unit: "",     icon: "🧍", max: 3,   tag: (v) => v < 0.2 ? "Stable" : "Changing" },
                        { label: "Duration",         val: status.screenUsage.features.duration_minutes, unit: "min",  icon: "⏱️", max: 60,  tag: (v) => v > 20 ? "Long sitting" : "Short" },
                        { label: "Heart Rate",       val: status.screenUsage.features.avg_heart_rate,   unit: "bpm",  icon: "❤️", max: 130, tag: (v) => v >= 60 && v <= 100 ? "Normal" : v > 100 ? "Elevated" : "Low" },
                        { label: "SpO2",             val: status.screenUsage.features.avg_spo2,         unit: "%",    icon: "🩸", max: 100, tag: (v) => v >= 97 ? "Good" : v >= 95 ? "Fair" : "Low" },
                        { label: "Time Risk",        val: status.screenUsage.features.time_risk,        unit: "",     icon: "🕐", max: 1,   tag: (v) => v >= 0.8 ? "Night" : v >= 0.4 ? "Evening" : "Daytime" },
                      ].map((f, i) => (
                        <div className="ml-feat-card" key={i}>
                          <div className="ml-feat-top">
                            <span>{f.icon}</span>
                            <div>
                              <p className="ml-feat-label">{f.label}</p>
                              <h4>{f.val} <small>{f.unit}</small></h4>
                            </div>
                            <span className="ml-feat-tag">{f.tag(f.val)}</span>
                          </div>
                          <div className="ml-bar-bg">
                            <div className="ml-bar-fill" style={{ width: `${Math.min((f.val / f.max) * 100, 100)}%`, background: cfg.color }} />
                          </div>
                        </div>
                      ))}
                    </div>

                    {status.screenUsage.patterns?.length > 0 && (
                      <div className="pattern-alerts">
                        {status.screenUsage.patterns.map((p, i) => (
                          <div className="pattern-alert" key={i}>{p}</div>
                        ))}
                      </div>
                    )}

                    <div className="ml-verdict">
                      <span>Final Decision:</span>
                      <strong style={{ color: cfg.color }}>{s} — {prob}% screen probability</strong>
                      <span className="ml-conf">Confidence: {status.screenUsage.confidence}%</span>
                    </div>
                  </div>
                )}

                <div className="chart-box">
                  <h3>📈 Live Sensor Activity</h3>
                  <p className="chart-sub">Acceleration Z &amp; Gyro X from band</p>
                  {chartData.length > 1 ? (
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="t" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Line type="monotone" dataKey="accelZ" stroke="#667eea" strokeWidth={2} dot={false} name="Accel Z" />
                        <Line type="monotone" dataKey="gyroX"  stroke="#f093fb" strokeWidth={2} dot={false} name="Gyro X" />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="no-data">⏳ Collecting sensor data...</div>
                  )}
                </div>

                <div className="tips-box">
                  <h3>💡 Health Tips for {currentUser.childName}</h3>
                  <div className="tips-grid">
                    {[
                      { icon: "👁️", tip: "Follow 20-20-20 rule: every 20 min, look 20 feet away for 20 sec" },
                      { icon: "🏃", tip: "Encourage 60 minutes of physical activity daily" },
                      { icon: "😴", tip: "No screens 1 hour before bedtime for better sleep" },
                      { icon: "💧", tip: "Stay hydrated — 6-8 glasses of water per day" },
                    ].map((t, i) => (
                      <div className="tip-card" key={i}>
                        <span>{t.icon}</span>
                        <p>{t.tip}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
