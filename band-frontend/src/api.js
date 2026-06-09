/**
 * Centralized Axios instance
 * Dev:  uses Vite proxy → localhost:5000
 * Prod: uses VITE_API_URL env var → Render backend URL
 */
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "",
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("band_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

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
