/**
 * Centralized Axios instance — all API calls go through here.
 * Base URL is read from Vite env (VITE_API_URL) with a dev fallback.
 */
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "",
  timeout: 10000,
  headers: { "Content-Type": "application/json" },
});

// Attach JWT token to every request automatically
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("band_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle 401 globally — clear session and reload to login
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("band_token");
      localStorage.removeItem("band_user");
      window.location.reload();
    }
    return Promise.reject(err);
  }
);

export default api;
