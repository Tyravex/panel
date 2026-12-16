import axios from "axios";

// Browser requests share cookie-based authentication; production defaults to the same-origin API proxy.
export const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_URL ||
    (import.meta.env.DEV
      ? "http://localhost:3000"
      : `${window.location.origin}/api`),
  withCredentials: true,
});
