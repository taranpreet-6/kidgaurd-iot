export default function StatusCard({ data }) {
  if (!data) return null;

  const { screenUsage, dataPoints, windowMinutes } = data;
  const status = screenUsage?.status || "UNKNOWN";

  const config = {
    HIGH:    { emoji: "❌", color: "#ff4d4d", label: "High Screen Usage Likely" },
    MEDIUM:  { emoji: "⚠️", color: "#ffa500", label: "Possible Screen Usage" },
    LOW:     { emoji: "✅", color: "#4caf50", label: "Active - Low Screen Usage" },
    UNKNOWN: { emoji: "❓", color: "#888",    label: "Not Enough Data" }
  };

  const c = config[status] || config.UNKNOWN;

  return (
    <div className="status-card" style={{ borderColor: c.color }}>
      <div className="status-emoji">{c.emoji}</div>
      <div className="status-info">
        <h2 style={{ color: c.color }}>{status}</h2>
        <p>{c.label}</p>
        <div className="status-meta">
          <span>Confidence: <strong>{screenUsage?.confidence ?? "--"}%</strong></span>
          <span>Data Points: <strong>{dataPoints}</strong></span>
          <span>Window: <strong>{windowMinutes} min</strong></span>
          <span>Source: <strong>{screenUsage?.source || "Rule-based"}</strong></span>
        </div>
        {screenUsage?.screen_probability !== undefined && (
          <div className="prob-bar">
            <label>Screen Probability: {screenUsage.screen_probability}%</label>
            <div className="bar-bg">
              <div className="bar-fill" style={{
                width: `${screenUsage.screen_probability}%`,
                background: c.color
              }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
