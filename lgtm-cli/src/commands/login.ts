import { Command } from "commander";
import http from "http";
import chalk from "chalk";
import { readConfig, writeConfig, isLoggedIn } from "../lib/auth";
import { success, error, info } from "../utils/output";
import axios from "axios";

const DEFAULT_API_URL = "https://api.looksgoodtomeow.in";

async function findAvailablePort(start: number, end: number): Promise<number> {
  for (let port = start; port <= end; port++) {
    const available = await new Promise<boolean>((resolve) => {
      const server = http.createServer();
      server.listen(port, () => {
        server.close(() => resolve(true));
      });
      server.on("error", () => resolve(false));
    });
    if (available) return port;
  }
  throw new Error("No available port found in range 52300-52400");
}

export function registerLogin(program: Command): void {
  program
    .command("login")
    .description("Authenticate with LGTM via GitHub OAuth")
    .action(async () => {
      const apiUrl = process.env.LGTM_API_URL || DEFAULT_API_URL;

      if (isLoggedIn()) {
        const cfg = readConfig()!;
        error(`Already logged in as ${cfg.username}. Run: lgtm logout first.`);
        return;
      }

      const port = await findAvailablePort(52300, 52400);
      const loginUrl = `${apiUrl}/auth/github?cli=true&port=${port}`;

      // Start local callback server
      let resolveToken: (data: { token: string; refresh: string }) => void;
      const tokenPromise = new Promise<{ token: string; refresh: string }>(
        (res) => {
          resolveToken = res;
        },
      );

      const server = http.createServer((req, res) => {
        const url = new URL(req.url!, `http://localhost:${port}`);
        const token = url.searchParams.get("token");
        const refresh = url.searchParams.get("refresh");
        if (token && refresh) {
          res.writeHead(200, { "Content-Type": "text/html" });
          res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>LGTM — Authenticated</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #0d0d0f;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      color: #e8e8f0;
    }
    .card {
      background: linear-gradient(145deg, #1a1a24, #13131a);
      border: 1px solid rgba(255,255,255,0.07);
      border-radius: 24px;
      padding: 48px 56px;
      text-align: center;
      box-shadow:
        8px 8px 24px rgba(0,0,0,0.5),
        -4px -4px 12px rgba(255,255,255,0.03),
        inset 2px 2px 6px rgba(255,255,255,0.04),
        inset -2px -2px 6px rgba(0,0,0,0.4);
      max-width: 420px;
      width: 90%;
      animation: pop 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    @keyframes pop {
      from { opacity: 0; transform: scale(0.88) translateY(16px); }
      to   { opacity: 1; transform: scale(1) translateY(0); }
    }
    .check {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 64px;
      height: 64px;
      border-radius: 50%;
      background: linear-gradient(145deg, #1a2e1a, #142014);
      box-shadow:
        6px 6px 16px rgba(0,0,0,0.5),
        -3px -3px 8px rgba(255,255,255,0.03),
        inset 2px 2px 4px rgba(255,255,255,0.05),
        inset -2px -2px 4px rgba(0,0,0,0.4);
      margin-bottom: 24px;
    }
    .check svg { width: 28px; height: 28px; }
    h1 {
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.3px;
      margin-bottom: 8px;
      color: #f0f0f8;
    }
    p {
      font-size: 13px;
      color: rgba(255,255,255,0.35);
      line-height: 1.6;
      margin-bottom: 28px;
    }
    .pill {
      display: inline-block;
      background: linear-gradient(145deg, #1e1e2e, #16161f);
      border: 1px solid rgba(255,255,255,0.06);
      border-radius: 999px;
      padding: 6px 18px;
      font-size: 11px;
      color: rgba(255,255,255,0.25);
      box-shadow:
        inset 1px 1px 3px rgba(0,0,0,0.4),
        inset -1px -1px 2px rgba(255,255,255,0.03);
    }
    .brand {
      font-size: 11px;
      color: rgba(255,255,255,0.12);
      margin-top: 28px;
      letter-spacing: 0.5px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="check">
      <svg viewBox="0 0 24 24" fill="none" stroke="#4ade80" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12"/>
      </svg>
    </div>
    <h1>You're logged in</h1>
    <p>Authentication successful.<br/>You can close this tab and return to your terminal.</p>
    <div class="pill">Return to terminal</div>
    <div class="brand">Looks Good To Meow</div>
  </div>
</body>
</html>`);
          resolveToken({ token, refresh });
        } else {
          res.writeHead(400);
          res.end("Missing token");
        }
      });

      server.listen(port);

      // Try to open browser
      try {
        const open = require("open");
        await open(loginUrl);
        console.log("Opening GitHub in your browser...");
      } catch {
        console.log("Could not open browser automatically.");
        console.log(`Open this URL manually: ${loginUrl}`);
      }

      console.log("Waiting for authentication... (press Ctrl+C to cancel)");

      // Timeout after 5 minutes
      const timeout = setTimeout(
        () => {
          server.close();
          error("Authentication timed out. Try again.");
          process.exit(1);
        },
        5 * 60 * 1000,
      );

      const { token, refresh } = await tokenPromise;
      clearTimeout(timeout);
      server.close();

      // Fetch user info
      const meRes = await axios.get(`${apiUrl}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const user = meRes.data.user ?? meRes.data;

      // Decode expiry from JWT payload
      const payload = JSON.parse(
        Buffer.from(token.split(".")[1], "base64").toString(),
      );
      const expiresAt = payload.exp * 1000;

      writeConfig({
        token,
        refreshToken: refresh,
        username: user.username,
        avatarUrl: user.avatarUrl || "",
        expiresAt,
        apiUrl,
      });

      success(`Logged in as ${user.username}`);

      // Post-login welcome with next steps
      console.log(chalk.dim("\n  Next steps:"));
      console.log(chalk.dim("  1. Install the GitHub App on your repos:"));
      console.log(
        chalk.cyan(
          "     https://github.com/apps/tarin-lgtm/installations/new\n",
        ),
      );
      console.log(chalk.dim("  2. Connect a repo:       lgtm repo connect"));
      console.log(chalk.dim("  3. Index the codebase:   lgtm repo index"));
      console.log(
        chalk.dim(
          "  4. Add your AI key:      lgtm config set-key --provider openai --key sk-...",
        ),
      );
      console.log(chalk.dim("  5. Run a review:         lgtm review\n"));
      console.log(
        chalk.dim("  Dashboard: https://looksgoodtomeow.in/dashboard"),
      );
      console.log(chalk.dim("  Docs:      https://looksgoodtomeow.in/docs\n"));
    });
}
