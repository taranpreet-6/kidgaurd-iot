import { useState, useEffect, useCallback } from "react";
import api from "../api.js";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
  LineChart, Line, RadialBarChart, RadialBar,
} from "recharts";
import "./Reports.css";

const DEVICE = "band001";
const PRIORITY_COLOR = { high: "#ff4757", medium: "#ffa502", low: "#2ed573", positive: "#667eea" };
const RISK_COLOR     = { HIGH: "#ff4757", MEDIUM: "#ffa502", LOW: "#2ed573" };
const SLEEP_COLOR    = { GOOD: "#2ed573", FAIR: "#ffa502", POOR: "#ff4757", NO_DATA: "#a0aec0" };

export default function Reports({ childName, user }) {
  const [analytics,  setAnalytics]  = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState("");
  const [activeTab,  setActiveTab]  = useState("overview");

  const fetchAnalytics = useCallback(async () => {
    try {
      setError("");
      const res = await api.get(
        `/api/sensor/analytics/${DEVICE}?childName=${encodeURIComponent(childName || "Child")}`
      );
      setAnalytics(res.data);
    } catch {
      setError("Failed to load analytics — check your connection.");
    } finally {
      setLoading(false);
    }
  }, [childName]);

  useEffect(() => {
    fetchAnalytics();
    const interval = setInterval(fetchAnalytics, 30000); // refresh every 30s
    return () => clearInterval(interval);
  }, [fetchAnalytics]);

  if (loading) return (
    <div className="reports">
      <h2>📊 Health Analytics</h2>
      <div className="report-loading">
        {[...Array(4)].map((_, i) => <div key={i} className="skeleton skeleton-chart" />)}
      </div>
    </div>
  );

  if (error) return (
    <div className="reports">
      <h2>📊 Health Analytics</h2>
      <div className="report-error"><p>{error}</p><button onClick={fetchAnalytics}>Retry</button></div>
    </div>
  );

  const s = analytics?.summary || {};
  const sleep = analytics?.sleep || {};
  const screenTime = analytics?.screenTime || {};
  const recs = analytics?.recommendations || [];
  const impact = analytics?.healthImpact || [];
  const hourly = analytics?.hourlyData || [];
  const ml = analytics?.currentML || {};

  // Pie data for movement
  const still  = hourly.reduce((sum, h) => sum + h.stillCount, 0);
  const active = hourly.reduce((sum, h) => sum + (h.readings - h.stillCount), 0);
  const movePie = [
    { name: "Still (Screen Risk)", value: still },
    { name: "Active",              value: active },
  ];

  // Screen time vs recommended
  const screenHours = parseFloat((s.screenTimeMin / 60).toFixed(1));
  const recommended = 2; // WHO recommendation hours
  const screenPie = [
    { name: "Used",      value: Math.min(screenHours, recommended + 2) },
    { name: "Remaining", value: Math.max(0, recommended - screenHours) },
  ];

  return (
    <div className="reports">
      <div className="reports-header">
        <div>
          <h2>📊 Health Analytics</h2>
          <p className="sub">
            AI-powered analysis for <strong>{childName}</strong>
            {s.totalReadings > 0 && <span className="data-count"> · {s.totalReadings} readings today</span>}
          </p>
        </div>
        <button className="refresh-btn" onClick={fetchAnalytics}>↻ Refresh</button>
      </div>

      {/* ── Tab Navigation ── */}
      <div className="tab-nav">
        {[
          { id: "overview",    label: "📋 Overview"    },
          { id: "screentime",  label: "📱 Screen Time" },
          { id: "sleep",       label: "😴 Sleep"       },
          { id: "health",      label: "❤️ Health"      },
          { id: "recs",        label: "💡 Recommendations" },
        ].map(t => (
          <button
            key={t.id}
            className={`tab-btn ${activeTab === t.id ? "active" : ""}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ══════════════════════════════════════════════════════
          TAB: OVERVIEW
      ══════════════════════════════════════════════════════ */}
      {activeTab === "overview" && (
        <>
          {/* Summary Cards */}
          <div className="summary-cards">
            <div className="sum-card" style={{ borderTop: `3px solid ${RISK_COLOR[s.screenStatus] || "#a0aec0"}` }}>
              <span>📱</span>
              <div>
                <p>Screen Time Today</p>
                <h3>{Math.floor(s.screenTimeMin / 60)}h {s.screenTimeMin % 60}m</h3>
                <small style={{ color: s.screenTimeMin > 120 ? "#ff4757" : "#2ed573" }}>
                  {s.screenTimeMin > 120 ? "Above limit" : "Within limit"}
                </small>
              </div>
            </div>
            <div className="sum-card" style={{ borderTop: `3px solid ${SLEEP_COLOR[s.sleepStatus] || "#a0aec0"}` }}>
              <span>😴</span>
              <div>
                <p>Sleep Last 24h</p>
                <h3>{s.sleepHours}h</h3>
                <small style={{ color: SLEEP_COLOR[s.sleepStatus] }}>
                  {s.sleepStatus === "GOOD" ? "Well rested" : s.sleepStatus === "FAIR" ? "Needs improvement" : s.sleepStatus === "POOR" ? "Sleep deprived" : "No data"}
                </small>
              </div>
            </div>
            <div className="sum-card" style={{ borderTop: `3px solid ${s.healthScore > 70 ? "#2ed573" : s.healthScore > 40 ? "#ffa502" : "#ff4757"}` }}>
              <span>🏥</span>
              <div>
                <p>Health Score</p>
                <h3>{s.healthScore}/100</h3>
                <small style={{ color: s.healthScore > 70 ? "#2ed573" : s.healthScore > 40 ? "#ffa502" : "#ff4757" }}>
                  {s.healthScore > 70 ? "Healthy" : s.healthScore > 40 ? "Moderate" : "At Risk"}
                </small>
              </div>
            </div>
            <div className="sum-card" style={{ borderTop: `3px solid ${RISK_COLOR[s.screenStatus] || "#a0aec0"}` }}>
              <span>🤖</span>
              <div>
                <p>AI Screen Risk</p>
                <h3>{s.screenProbability}%</h3>
                <small style={{ color: RISK_COLOR[s.screenStatus] }}>
                  {s.screenStatus || "Unknown"}
                </small>
              </div>
            </div>
          </div>

          {/* Hourly Activity Chart */}
          <div className="report-card full-width">
            <h3>📈 Hourly Screen Risk Today</h3>
            <p className="chart-desc">Percentage of time in still/screen-risk posture per hour</p>
            {hourly.length > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={hourly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="hour" tickFormatter={h => `${h}:00`} tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="%" domain={[0, 100]} />
                  <Tooltip formatter={(v) => [`${v}%`, "Screen Risk"]} labelFormatter={h => `${h}:00`} />
                  <Bar dataKey="screenRisk" name="Screen Risk %" radius={[4, 4, 0, 0]}
                    fill="#667eea"
                    label={false}
                  >
                    {hourly.map((entry, i) => (
                      <Cell key={i} fill={entry.screenRisk > 70 ? "#ff4757" : entry.screenRisk > 40 ? "#ffa502" : "#2ed573"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : <div className="no-data">⏳ No hourly data yet</div>}
          </div>

          {/* Health Impact */}
          {impact.length > 0 && (
            <div className="report-card full-width">
              <h3>⚠️ Health Impact Analysis</h3>
              <p className="chart-desc">AI-assessed risks based on today's screen time and sleep data</p>
              <div className="impact-grid">
                {impact.map((item, i) => (
                  <div key={i} className={`impact-item risk-${item.risk.toLowerCase()}`}>
                    <div className="impact-header">
                      <span className="impact-area">{item.area}</span>
                      <span className={`impact-badge ${item.risk.toLowerCase()}`}>{item.risk}</span>
                    </div>
                    <p className="impact-detail">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* ══════════════════════════════════════════════════════
          TAB: SCREEN TIME
      ══════════════════════════════════════════════════════ */}
      {activeTab === "screentime" && (
        <>
          <div className="report-grid">
            <div className="report-card">
              <h3>📱 Screen Time vs Limit</h3>
              <div className="screen-time-display">
                <div className="st-big" style={{ color: s.screenTimeMin > 120 ? "#ff4757" : "#2ed573" }}>
                  {Math.floor(s.screenTimeMin / 60)}h {s.screenTimeMin % 60}m
                </div>
                <div className="st-label">of 2h recommended</div>
                <div className="st-bar-bg">
                  <div
                    className="st-bar-fill"
                    style={{
                      width: `${Math.min((s.screenTimeMin / 120) * 100, 100)}%`,
                      background: s.screenTimeMin > 120 ? "#ff4757" : s.screenTimeMin > 90 ? "#ffa502" : "#2ed573",
                    }}
                  />
                </div>
                <div className="st-sub">
                  {s.highRiskMin > 0 && <span style={{ color: "#ff4757" }}>⚠️ {s.highRiskMin}m high-risk screen time</span>}
                </div>
              </div>
            </div>

            <div className="report-card">
              <h3>🔄 Movement Distribution</h3>
              {still + active > 0 ? (
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={movePie} cx="50%" cy="50%" outerRadius={75} dataKey="value" label={({ name, percent }) => `${(percent * 100).toFixed(0)}%`}>
                      <Cell fill="#ff4757" />
                      <Cell fill="#2ed573" />
                    </Pie>
                    <Legend />
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : <div className="no-data">⏳ No data yet</div>}
            </div>
          </div>

          {/* Session breakdown */}
          {screenTime.sessions?.length > 0 && (
            <div className="report-card full-width">
              <h3>📋 Screen Sessions Today</h3>
              <div className="sessions-list">
                {screenTime.sessions.slice(-10).reverse().map((sess, i) => (
                  <div key={i} className="session-item">
                    <div className="session-time">
                      {new Date(sess.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      {" → "}
                      {new Date(sess.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </div>
                    <div className="session-dur">{sess.durationMin}m</div>
                    <div className={`session-risk risk-${sess.screenRisk.toLowerCase()}`}>
                      {sess.screenRisk}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ML Feature Analysis */}
          {ml.features && (
            <div className="report-card full-width">
              <h3>🤖 AI Feature Analysis (Current 30-min Window)</h3>
              <p className="chart-desc">Random Forest analyzing 7 real-time features</p>
              <div className="feature-grid">
                {[
                  { label: "Accel Magnitude",  val: ml.features.accel_magnitude,  unit: "m/s²", max: 15  },
                  { label: "Gyro Magnitude",   val: ml.features.gyro_magnitude,   unit: "°/s",  max: 4   },
                  { label: "Posture Variance", val: ml.features.posture_variance, unit: "",     max: 3   },
                  { label: "Duration",         val: ml.features.duration_minutes, unit: "min",  max: 60  },
                  { label: "Heart Rate",       val: ml.features.avg_heart_rate,   unit: "bpm",  max: 130 },
                  { label: "SpO2",             val: ml.features.avg_spo2,         unit: "%",    max: 100 },
                  { label: "Time Risk",        val: ml.features.time_risk,        unit: "",     max: 1   },
                ].map((f, i) => (
                  <div key={i} className="feature-item">
                    <div className="feature-label">{f.label}</div>
                    <div className="feature-val">{f.val} <small>{f.unit}</small></div>
                    <div className="feature-bar-bg">
                      <div className="feature-bar-fill" style={{ width: `${Math.min((f.val / f.max) * 100, 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="ml-verdict-row">
                <span>AI Decision:</span>
                <strong style={{ color: RISK_COLOR[ml.status] || "#a0aec0" }}>
                  {ml.status} — {ml.screen_probability}% screen probability
                </strong>
                <span className="conf-badge">Confidence: {ml.confidence}%</span>
              </div>
            </div>
          )}
        </>
      )}

      {/* ══════════════════════════════════════════════════════
          TAB: SLEEP
      ══════════════════════════════════════════════════════ */}
      {activeTab === "sleep" && (
        <>
          {/* Sleep Summary */}
          <div className="sleep-summary-card">
            <div className="sleep-score-circle" style={{
              background: `conic-gradient(${SLEEP_COLOR[sleep.status] || "#a0aec0"} ${(sleep.totalSleepHours / 10) * 360}deg, #f0f0f0 0deg)`
            }}>
              <div className="sleep-score-inner">
                <span>{sleep.totalSleepHours}h</span>
                <small>sleep</small>
              </div>
            </div>
            <div className="sleep-details">
              <h3>Sleep Analysis</h3>
              <div className="sleep-stat-row">
                <span>Quality Score</span>
                <strong style={{ color: sleep.avgQuality > 70 ? "#2ed573" : sleep.avgQuality > 40 ? "#ffa502" : "#ff4757" }}>
                  {sleep.avgQuality}/100
                </strong>
              </div>
              <div className="sleep-stat-row">
                <span>Bedtime</span>
                <strong>{sleep.bedtime || "Not detected"}</strong>
              </div>
              <div className="sleep-stat-row">
                <span>Wake Time</span>
                <strong>{sleep.wakeTime || "Not detected"}</strong>
              </div>
              <div className="sleep-stat-row">
                <span>Sleep Deficit</span>
                <strong style={{ color: sleep.deficit > 60 ? "#ff4757" : "#2ed573" }}>
                  {sleep.deficit > 0 ? `${Math.round(sleep.deficit / 60)}h ${sleep.deficit % 60}m short` : "None ✅"}
                </strong>
              </div>
              <div className="sleep-stat-row">
                <span>Status</span>
                <span className={`sleep-status-badge ${(sleep.status || "NO_DATA").toLowerCase()}`}>
                  {sleep.status === "GOOD" ? "✅ Well Rested" :
                   sleep.status === "FAIR" ? "⚠️ Fair" :
                   sleep.status === "POOR" ? "❌ Sleep Deprived" : "❓ No Data"}
                </span>
              </div>
            </div>
          </div>

          {/* Sleep Windows */}
          {sleep.windows?.length > 0 && (
            <div className="report-card full-width">
              <h3>🛏️ Sleep Periods Detected</h3>
              {sleep.windows.map((w, i) => (
                <div key={i} className="sleep-window">
                  <div className="sw-time">
                    {new Date(w.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    {" → "}
                    {w.ongoing ? "ongoing" : new Date(w.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </div>
                  <div className="sw-dur">{Math.floor(w.durationMin / 60)}h {w.durationMin % 60}m</div>
                  <div className="sw-quality">
                    <div className="sw-quality-bar">
                      <div style={{ width: `${w.quality}%`, background: w.quality > 70 ? "#2ed573" : w.quality > 40 ? "#ffa502" : "#ff4757" }} />
                    </div>
                    <span>{w.quality}/100</span>
                  </div>
                  {w.avgHR && <div className="sw-hr">❤️ {w.avgHR} bpm avg</div>}
                </div>
              ))}
            </div>
          )}

          {/* Sleep Alerts */}
          {sleep.alerts?.length > 0 && (
            <div className="report-card full-width">
              <h3>🔔 Sleep Alerts</h3>
              {sleep.alerts.map((a, i) => (
                <div key={i} className={`alert-item alert-${a.type}`}>
                  <span className="alert-icon">{a.icon}</span>
                  <span>{a.message}</span>
                </div>
              ))}
            </div>
          )}

          {sleep.windows?.length === 0 && (
            <div className="report-card full-width">
              <div className="no-data">
                😴 No sleep periods detected in the last 24 hours.<br />
                <small>Sleep is detected when the band shows very low movement and resting heart rate for 20+ minutes.</small>
              </div>
            </div>
          )}
        </>
      )}

      {/* ══════════════════════════════════════════════════════
          TAB: HEALTH
      ══════════════════════════════════════════════════════ */}
      {activeTab === "health" && (
        <>
          <div className="report-grid">
            <div className="report-card">
              <h3>🏥 Health Score Breakdown</h3>
              <div className="health-breakdown">
                {[
                  { label: "Heart Rate",    score: ml.features?.avg_heart_rate >= 60 && ml.features?.avg_heart_rate <= 100 ? 25 : 15, max: 25, icon: "❤️" },
                  { label: "SpO2",          score: ml.features?.avg_spo2 >= 97 ? 25 : ml.features?.avg_spo2 >= 95 ? 18 : 10, max: 25, icon: "🩸" },
                  { label: "Movement",      score: ml.features?.gyro_magnitude > 0.3 ? 25 : ml.features?.gyro_magnitude > 0.1 ? 15 : 8, max: 25, icon: "🏃" },
                  { label: "Screen Usage",  score: (ml.screen_probability || 0) < 30 ? 25 : (ml.screen_probability || 0) < 60 ? 15 : 5, max: 25, icon: "📱" },
                ].map((item, i) => (
                  <div key={i} className="hb-item">
                    <span className="hb-icon">{item.icon}</span>
                    <div className="hb-info">
                      <span className="hb-label">{item.label}</span>
                      <div className="hb-bar-bg">
                        <div className="hb-bar-fill" style={{
                          width: `${(item.score / item.max) * 100}%`,
                          background: item.score >= item.max * 0.8 ? "#2ed573" : item.score >= item.max * 0.5 ? "#ffa502" : "#ff4757",
                        }} />
                      </div>
                    </div>
                    <span className="hb-score">{item.score}/{item.max}</span>
                  </div>
                ))}
                <div className="hb-total">
                  Total: <strong style={{ color: s.healthScore > 70 ? "#2ed573" : s.healthScore > 40 ? "#ffa502" : "#ff4757" }}>
                    {s.healthScore}/100
                  </strong>
                </div>
              </div>
            </div>

            <div className="report-card">
              <h3>⚠️ Health Impact</h3>
              {impact.length > 0 ? (
                <div className="impact-list">
                  {impact.map((item, i) => (
                    <div key={i} className={`impact-row risk-${item.risk.toLowerCase()}`}>
                      <div className="impact-row-header">
                        <span className="impact-area-label">{item.area}</span>
                        <span className={`impact-badge ${item.risk.toLowerCase()}`}>{item.risk}</span>
                      </div>
                      <p>{item.detail}</p>
                    </div>
                  ))}
                </div>
              ) : <div className="no-data">No health impacts detected</div>}
            </div>
          </div>

          {/* ML Patterns */}
          {ml.patterns?.length > 0 && (
            <div className="report-card full-width">
              <h3>🔍 AI Detected Patterns</h3>
              {ml.patterns.map((p, i) => (
                <div key={i} className="pattern-alert">{p}</div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ══════════════════════════════════════════════════════
          TAB: RECOMMENDATIONS
      ══════════════════════════════════════════════════════ */}
      {activeTab === "recs" && (
        <>
          {recs.length === 0 ? (
            <div className="report-card full-width">
              <div className="no-data">
                🌟 No recommendations right now — {childName} is doing great!
              </div>
            </div>
          ) : (
            <div className="recs-list">
              {recs.map((rec, i) => (
                <div key={i} className={`rec-card priority-${rec.priority}`}>
                  <div className="rec-header">
                    <span className="rec-icon">{rec.icon}</span>
                    <div className="rec-title-area">
                      <h4>{rec.title}</h4>
                      <span className={`rec-priority priority-${rec.priority}`}>
                        {rec.priority.toUpperCase()}
                      </span>
                    </div>
                  </div>
                  <p className="rec-message">{rec.message}</p>
                  <div className="rec-action">
                    <span className="rec-action-label">✅ Action:</span> {rec.action}
                  </div>
                  <div className="rec-impact">
                    <span className="rec-impact-label">📈 Impact:</span> {rec.impact}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
