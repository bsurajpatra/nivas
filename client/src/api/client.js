/**
 * Shared Axios HTTP client bound strictly to `${env.apiBaseUrl}/api`.
 * Injects stored JWT Bearer tokens and clears credentials on 401 responses.
 */
import axios from "axios";
import { env } from "../config/env";

const apiClient = axios.create({
  baseURL: `${env.apiBaseUrl}/api`,
});

// Attach JWT token from localStorage when available.
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("nivas_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Clear stored credentials on 401 so protected routes redirect back to /login.
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("nivas_token");
      localStorage.removeItem("nivas_user");
    }
    return Promise.reject(error);
  }
);

export default apiClient;
