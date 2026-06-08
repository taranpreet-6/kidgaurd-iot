import { useState } from "react";
import api from "../api.js";
import "./Settings.css";

export default function Settings({ user, onLogout, onUserUpdate }) {
  const [name,      setName]      = useState(user.name      || "");
  const [childName, setChildName] = useState(user.childName || "");
  const [alerts,    setAlerts]    = useState({ high: true, medium: true });
  const [saving,    setSaving]    = useState(false);
  const [saved,     setSaved]     = useState(false);
  const [error,     setError]     = useState("");

  const save = async () => {
    setSaving(true);
    setError("");
    setSaved(false);

    try {
      // Save to database via API
      const res = await api.put("/api/auth/profile", { name, childName });

      // Update localStorage with new values
      const updated = { ...user, name: res.data.user.name, childName: res.data.user.childName };
      localStorage.setItem("band_user", JSON.stringify(updated));

      // Notify parent component to re-render with new name
      if (onUserUpdate) onUserUpdate(updated);

      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save — check your connection");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="settings">
      <h2>⚙️ Settings</h2>
      <p className="sub">Manage your account and preferences</p>

      {/* Profile */}
      <div className="set-card">
        <h3>👤 Profile</h3>
        <div className="set-row">
          <label>Parent Name</label>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Enter parent name"
          />
        </div>
        <div className="set-row">
          <label>Email</label>
          <input value={user.email} disabled />
        </div>
        <div className="set-row">
          <label>Child's Name</label>
          <input
            value={childName}
            onChange={e => setChildName(e.target.value)}
            placeholder="Enter child name"
          />
        </div>
      </div>

      {/* Device */}
      <div className="set-card">
        <h3>📡 Device</h3>
        <div className="set-row">
          <label>Device ID</label>
          <input value="band001" disabled />
        </div>
        <div className="set-row">
          <label>Status</label>
          <span className="badge-green">● Connected</span>
        </div>
      </div>

      {/* Alerts */}
      <div className="set-card">
        <h3>🔔 Alert Preferences</h3>
        <div className="toggle-row">
          <div>
            <p>High Screen Usage Alert</p>
            <span>Notify when screen usage is HIGH</span>
          </div>
          <div
            className={`toggle ${alerts.high ? "on" : ""}`}
            onClick={() => setAlerts(a => ({ ...a, high: !a.high }))}
            role="switch"
            aria-checked={alerts.high}
          />
        </div>
        <div className="toggle-row">
          <div>
            <p>Medium Screen Usage Alert</p>
            <span>Notify when screen usage is MEDIUM</span>
          </div>
          <div
            className={`toggle ${alerts.medium ? "on" : ""}`}
            onClick={() => setAlerts(a => ({ ...a, medium: !a.medium }))}
            role="switch"
            aria-checked={alerts.medium}
          />
        </div>
      </div>

      <div className="set-actions">
        {saved  && <span className="saved-msg">✅ Saved successfully!</span>}
        {error  && <span className="error-msg">❌ {error}</span>}
        <button className="btn-save" onClick={save} disabled={saving}>
          {saving ? "Saving..." : "Save Changes"}
        </button>
        <button className="btn-logout" onClick={onLogout}>Logout</button>
      </div>
    </div>
  );
}
