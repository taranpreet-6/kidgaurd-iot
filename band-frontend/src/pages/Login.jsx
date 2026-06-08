import { useState } from "react";
import api from "../api.js";
import "./Auth.css";

export default function Login({ onAuth, onSwitch }) {
  const [form, setForm]       = useState({ email: "", password: "" });
  const [error, setError]     = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await api.post("/api/auth/login", form);
      localStorage.setItem("band_token", res.data.token);
      onAuth(res.data.user);
    } catch (err) {
      setError(err.response?.data?.error || "Login failed — check your connection");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-bg">
      <div className="auth-card">
        <div className="auth-logo">🩺</div>
        <h1>KidGuard</h1>
        <p className="auth-sub">Child Health Monitor</p>

        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              placeholder="you@email.com"
              required
              autoComplete="email"
              value={form.email}
              onChange={set("email")}
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              placeholder="••••••••"
              required
              autoComplete="current-password"
              value={form.password}
              onChange={set("password")}
            />
          </div>

          {error && <p className="err" role="alert">{error}</p>}

          <button className="btn-primary" type="submit" disabled={loading}>
            {loading ? <span className="spinner" /> : "Sign In"}
          </button>
        </form>

        <p className="switch">
          Don&apos;t have an account?{" "}
          <span onClick={onSwitch} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onSwitch()}>
            Sign Up
          </span>
        </p>
      </div>
    </div>
  );
}
