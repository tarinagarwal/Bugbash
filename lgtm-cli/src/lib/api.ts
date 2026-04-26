import axios, { AxiosInstance } from "axios";
import { autoRefresh, readConfig, clearConfig } from "./auth";

const api: AxiosInstance = axios.create();

api.interceptors.request.use(async (config) => {
  const token = await autoRefresh();
  const cfg = readConfig();
  config.baseURL = cfg?.apiUrl || "https://api.looksgoodtomeow.in";
  config.headers = config.headers || {};
  config.headers["Authorization"] = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    // Network errors
    if (err.code === "ECONNREFUSED" || err.code === "ENOTFOUND") {
      console.error("\n✗ Could not connect to LGTM servers.");
      console.error("  Check your internet connection and try again.");
      console.error(
        "  If the problem persists, check: https://looksgoodtomeow.in\n",
      );
      process.exit(1);
    }
    if (err.code === "ETIMEDOUT" || err.code === "ECONNRESET") {
      console.error("\n✗ Connection timed out.");
      console.error(
        "  The server may be temporarily unavailable. Try again in a moment.\n",
      );
      process.exit(1);
    }

    const status = err.response?.status;
    const serverMsg =
      err.response?.data?.error || err.response?.data?.message || "";

    if (status === 401) {
      clearConfig();
      console.error("✗ Session expired. Run: lgtm login");
      process.exit(1);
    }
    if (status === 402) {
      console.error("\n✗ Free plan limit reached (50 reviews/month).");
      console.error("  Upgrade to Pro for unlimited reviews:");
      console.error("  https://looksgoodtomeow.in/dashboard/pricing\n");
      process.exit(1);
    }
    if (status === 403) {
      console.error(
        `✗ Access denied.${serverMsg ? ` ${serverMsg}` : " You may not have permission for this action."}`,
      );
      process.exit(1);
    }
    if (status === 409) {
      // Let caller handle conflict (e.g. review already in progress)
      return Promise.reject(err);
    }
    if (status === 429) {
      const retryAfter = err.response?.headers?.["retry-after"];
      console.error("\n✗ Rate limited. Too many requests.");
      if (retryAfter) {
        console.error(`  Try again in ${retryAfter} seconds.`);
      } else {
        console.error("  Wait a moment and try again.");
      }
      console.error(
        "  Tip: Use a model with higher rate limits. See: lgtm config set-model\n",
      );
      process.exit(1);
    }
    if (status >= 500) {
      console.error(
        `\n✗ Server error (${status}).${serverMsg ? ` ${serverMsg}` : ""}`,
      );
      console.error("  This is on our end. Try again in a few minutes.");
      console.error("  If it persists, contact: tarinagarwal@gmail.com\n");
      process.exit(1);
    }
    // 400, 404, etc. — let the caller handle with specific messages
    return Promise.reject(err);
  },
);

export default api;
