import { Command } from "commander";
import { isLoggedIn, readConfig, clearConfig } from "../lib/auth";
import api from "../lib/api";
import { success, error } from "../utils/output";
import { confirm } from "../utils/prompt";

export function registerLogout(program: Command): void {
  program
    .command("logout")
    .description("Log out of LGTM")
    .action(async () => {
      if (!isLoggedIn()) {
        error("Not logged in.");
        return;
      }

      const cfg = readConfig()!;
      const ok = await confirm(`Log out as ${cfg.username}?`);
      if (!ok) return;

      try {
        await api.post("/auth/logout", { refreshToken: cfg.refreshToken });
      } catch {
        // best-effort — clear locally regardless
      }

      clearConfig();
      success("Logged out successfully");
    });
}
