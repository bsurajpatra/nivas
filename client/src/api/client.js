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

// Clear stored credentials on 401 or ACCOUNT_DEACTIVATED 403 and notify active sessions.
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const code = error.response?.data?.code;
    const hadSession = Boolean(localStorage.getItem("nivas_token"));

    if (status === 401) {
      localStorage.removeItem("nivas_token");
      localStorage.removeItem("nivas_user");
    } else if (status === 403 && code === "ACCOUNT_DEACTIVATED" && hadSession) {
      localStorage.removeItem("nivas_token");
      localStorage.removeItem("nivas_user");
      window.dispatchEvent(
        new CustomEvent("nivas:account-deactivated", {
          detail: {
            message:
              error.response?.data?.message ||
              "Your account has been deactivated. Contact the society admin.",
          },
        })
      );
    }

    return Promise.reject(error);
  }
);

export default apiClient;
