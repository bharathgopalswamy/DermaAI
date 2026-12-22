import axios from "axios";

// VITE_API_URL is the API's origin (e.g. http://localhost:5000 in Docker Compose).
const API_ORIGIN = import.meta.env.VITE_API_URL || "https://dermaai-yu8u.onrender.com";

const API = axios.create({
  baseURL: `${API_ORIGIN.replace(/\/$/, "")}/api`,
});

// Every request carries the login token; the server checks it on every route.
API.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/** Forgets the login on this device. */
export function clearSession() {
  localStorage.removeItem("token");
  localStorage.removeItem("currentUser");
  localStorage.removeItem("latestScan");
}

// An expired or invalid login sends the user back to the login page.
API.interceptors.response.use(
  (response) => response,
  (error) => {
    const isAuthCall = error.config?.url?.startsWith("/auth/");
    if (error.response?.status === 401 && !isAuthCall) {
      clearSession();
      if (window.location.pathname !== "/login") window.location.assign("/login?expired=1");
    }
    return Promise.reject(error);
  }
);

/** "/api/scans/1/image" → "/scans/1/image" (a path for this client). */
export function apiPath(url) {
  return String(url || "").replace(/^\/api(?=\/)/, "");
}

export default API;
