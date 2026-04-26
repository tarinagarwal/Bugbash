import fs from "fs";
import path from "path";
import os from "os";
import axios from "axios";

export interface Config {
  token: string;
  refreshToken: string;
  username: string;
  avatarUrl: string;
  expiresAt: number; // unix timestamp ms
  apiUrl: string;
}

export function getConfigPath(): string {
  return path.join(os.homedir(), ".lgtm", "config.json");
}

export function readConfig(): Config | null {
  try {
    const raw = fs.readFileSync(getConfigPath(), "utf-8");
    return JSON.parse(raw) as Config;
  } catch {
    return null;
  }
}

export function writeConfig(config: Config): void {
  const dir = path.join(os.homedir(), ".lgtm");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(getConfigPath(), JSON.stringify(config, null, 2), "utf-8");
}

export function clearConfig(): void {
  try {
    fs.unlinkSync(getConfigPath());
  } catch {
    // already gone
  }
}

export function isLoggedIn(): boolean {
  return readConfig() !== null;
}

/**
 * Returns the frontend client URL derived from the API URL.
 * localhost:3000 → localhost:5173, production → https://looksgoodtomeow.in
 */
export function getClientUrl(): string {
  const config = readConfig();
  const apiUrl = config?.apiUrl || "https://api.looksgoodtomeow.in";
  if (apiUrl.includes("localhost") || apiUrl.includes("127.0.0.1")) {
    return "http://localhost:5173";
  }
  return "https://looksgoodtomeow.in";
}

export function getToken(): string | null {
  return readConfig()?.token ?? null;
}

export async function autoRefresh(): Promise<string> {
  const config = readConfig();
  if (!config) {
    console.error("✗ Not logged in. Run: lgtm login");
    process.exit(1);
  }

  // If token expires in more than 60 seconds, use it as-is
  if (config.expiresAt - Date.now() > 60_000) {
    return config.token;
  }

  // Try to refresh
  try {
    const apiUrl = config.apiUrl || "https://api.looksgoodtomeow.in";
    const res = await axios.post(`${apiUrl}/auth/refresh`, {
      refreshToken: config.refreshToken,
    });
    const newToken = res.data.accessToken;
    const newRefresh = res.data.refreshToken;

    if (!newToken || !newRefresh) {
      throw new Error("Invalid refresh response");
    }

    // Decode expiry from new JWT
    const payload = JSON.parse(
      Buffer.from(newToken.split(".")[1], "base64").toString(),
    );
    const expiresAt = payload.exp * 1000;

    writeConfig({
      ...config,
      token: newToken,
      refreshToken: newRefresh,
      expiresAt,
    });
    return newToken;
  } catch {
    clearConfig();
    console.error(
      "✗ Your session has expired. Run: lgtm login to re-authenticate.",
    );
    process.exit(1);
  }
}
