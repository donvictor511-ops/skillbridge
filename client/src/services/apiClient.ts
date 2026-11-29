import axios from "axios";
import type { AxiosInstance } from "axios";

export const apiBaseURL: string = import.meta.env.PROD
  ? "/api/v1"
  : import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4000/api/v1";

// The one shared Axios instance. All API calls in the app go through
// service files that import this client, never directly from components.
export const apiClient: AxiosInstance = axios.create({
  baseURL: apiBaseURL,
  // Render's free instance can take 50 seconds or more to wake after idle.
  // A 10-second client cutoff made the first request fail before the API was
  // available, so allow enough time for the service to start.
  timeout: 70_000,
  headers: { "Content-Type": "application/json" },
  // Send the session cookie to the API (and accept a new one).
  withCredentials: true,
});
