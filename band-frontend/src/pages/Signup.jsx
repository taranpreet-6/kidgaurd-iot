import { useState } from "react";
import api from "../api.js";
import "./Auth.css";

export default function Signup({ onAuth, onSwitch }) {
  const [form, setForm]       = useState({ name: "", email: "", password: "", childName: "" });
  const [error, setError]     = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (form.password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await api.post("/api/auth/signup", form);
      localStorage.setItem("band_token", res.data.token);
      onAuth(res.data.user);
    } catch (err) {
      setError(err.response?.data?.error || "Signup failed — check your connection");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-bg">
      <div className="auth-card">
        <div className="auth-logo">🩺</div>
        <h1>KidGuard</h1>
        <p className="auth-sub">Create your account</p>

        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="su-name">Your Name</label>
            <input id="su-name" placeholder="Parent name" required value={form.name} onChange={set("name")} autoComplete="name" />
          </div>
          <div className="field">
            <label htmlFor="su-child">Child&apos;s Name</label>
            <input id="su-child" placeholder="Child's name" required value={form.childName} onChange={set("childName")} />
          </div>
          <div className="field">
            <label htmlFor="su-email">Email</label>
            <input id="su-email" type="email" placeholder="you@email.com" required value={form.email} onChange={set("email")} autoComplete="email" />
          </div>
          <div className="field">
            <label htmlFor="su-pass">Password <span className="hint">(min 6 chars)</span></label>
            <input id="su-pass" type="password" placeholder="••••••••" required value={form.password} onChange={set("password")} autoComplete="new-password" />
          </div>

          {error && <p className="err" role="alert">{error}</p>}

          <button className="btn-primary" type="submit" disabled={loading}>
            {loading ? <span className="spinner" /> : "Create Account"}
          </button>
        </form>

        <p className="switch">
          Already have an account?{" "}
          <span onClick={onSwitch} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onSwitch()}>
            Sign In
          </span>
        </p>
      </div>
    </div>
  );
}
