import { useState, useEffect } from "react";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import Dashboard from "./pages/Dashboard.jsx";

export default function App() {
  const [page, setPage]   = useState("login");
  const [user, setUser]   = useState(null);

  useEffect(() => {
    const saved = localStorage.getItem("band_user");
    if (saved) { setUser(JSON.parse(saved)); setPage("dashboard"); }
  }, []);

  const handleAuth = (userData) => {
    setUser(userData);
    localStorage.setItem("band_user", JSON.stringify(userData));
    setPage("dashboard");
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem("band_user");
    localStorage.removeItem("band_token");
    setPage("login");
  };

  if (page === "dashboard" && user)
    return <Dashboard user={user} onLogout={handleLogout} />;
  if (page === "signup")
    return <Signup onAuth={handleAuth} onSwitch={() => setPage("login")} />;
  return <Login onAuth={handleAuth} onSwitch={() => setPage("signup")} />;
}
