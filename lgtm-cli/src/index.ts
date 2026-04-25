import fs from "fs";
import path from "path";
import os from "os";
import { Command } from "commander";
import chalk from "chalk";
// eslint-disable-next-line @typescript-eslint/no-var-requires
const boxen = require("boxen");

// Load ~/.lgtm/.env into process.env if it exists
const lgtmEnvPath = path.join(os.homedir(), ".lgtm", ".env");
if (fs.existsSync(lgtmEnvPath)) {
  const lines = fs.readFileSync(lgtmEnvPath, "utf-8").split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed
      .slice(eq + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

import { registerLogin } from "./commands/login";
import { registerLogout } from "./commands/logout";
import { registerWhoami } from "./commands/whoami";
import { registerRepo } from "./commands/repo";
import { registerConfig } from "./commands/config";
import { registerReview } from "./commands/review";

process.on("uncaughtException", (err) => {
  console.error(`\n✗ Something went wrong.\n  Error: ${err.message}\n`);
  console.error(
    `  If this keeps happening, visit: https://looksgoodtomeow.in/docs`,
  );
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason);
  const code = (reason as any)?.code || "";
  if (
    msg.includes("ECONNREFUSED") ||
    msg.includes("ENOTFOUND") ||
    code === "ECONNREFUSED" ||
    code === "ENOTFOUND"
  ) {
    console.error("\n✗ Could not connect to LGTM servers.");
    console.error("  Check your internet connection and try again.");
  } else {
    console.error(
      `\n✗ Something went wrong.\n  Error: ${msg || code || "Unknown error"}`,
    );
    console.error(
      `  If this keeps happening, visit: https://looksgoodtomeow.in/docs`,
    );
  }
  process.exit(1);
});

function row(cmd: string, desc: string): string {
  return `  ${chalk.green(cmd.padEnd(26))}${chalk.white(desc)}`;
}

function flag(f: string, desc: string): string {
  return `    ${chalk.yellow(f.padEnd(24))}${chalk.dim(desc)}`;
}

function printHelp() {
  // ── Header ──────────────────────────────────────────────
  console.log(
    boxen(
      `${chalk.bold.cyan("LGTM")}  ${chalk.dim("·")}  ${chalk.bold("Looks Good To Meow")}\n` +
        chalk.dim("AI-powered code review before you push."),
      { padding: 1, borderStyle: "round", borderColor: "cyan" },
    ),
  );

  console.log(
    `\n${chalk.dim("  Usage:")}  lgtm ${chalk.cyan("<command>")} ${chalk.yellow("[flags]")}\n`,
  );

  // ── Auth ─────────────────────────────────────────────────
  console.log(chalk.bold("  AUTH\n"));
  console.log(row("login", "Authenticate via GitHub OAuth"));
  console.log(row("logout", "Log out and clear saved credentials"));
  console.log(row("whoami", "Show logged-in user and AI config"));

  // ── Repo ─────────────────────────────────────────────────
  console.log(chalk.bold("\n  REPO\n"));
  console.log(row("repo connect", "Connect current repo to LGTM"));
  console.log(
    flag("--repo <owner/repo>", "Specify repo  (default: git remote)"),
  );
  console.log(row("repo status", "Show connection and index status"));
  console.log(flag("--repo <owner/repo>", "Specify repo"));
  console.log(row("repo index", "Index codebase for AI context"));
  console.log(flag("--repo <owner/repo>", "Specify repo"));
  console.log(row("repo list", "List all connected repos"));
  console.log(row("repo disconnect", "Disconnect repo from LGTM"));
  console.log(flag("--repo <owner/repo>", "Specify repo"));

  // ── Config ───────────────────────────────────────────────
  console.log(chalk.bold("\n  CONFIG\n"));
  console.log(row("config set-key", "Save an AI provider API key"));
  console.log(flag("--provider <name>", "openai or gemini  (required)"));
  console.log(flag("--key <apikey>", "Your API key  (required)"));
  console.log(row("config set-model", "Set the default AI model"));
  console.log(flag("--provider <name>", "Provider name  (required)"));
  console.log(
    flag("--model <model>", "Model name  (omit to pick interactively)"),
  );
  console.log(row("config show", "Show current AI config with masked keys"));
  console.log(row("config remove-key", "Remove a provider API key"));
  console.log(flag("--provider <name>", "Provider name  (required)"));

  // ── Review ───────────────────────────────────────────────
  console.log(chalk.bold("\n  REVIEW\n"));
  console.log(row("review", "Review local uncommitted changes"));
  console.log(flag("--staged", "Only review staged changes"));
  console.log(flag("--pr <number>", "Trigger review for a GitHub PR number"));

  // ── Quickstart box ───────────────────────────────────────
  const qs =
    chalk.dim("$ ") +
    chalk.green("lgtm login") +
    "\n" +
    chalk.dim("$ ") +
    chalk.green("lgtm repo connect") +
    "\n" +
    chalk.dim("$ ") +
    chalk.green("lgtm repo index") +
    "\n" +
    chalk.dim("$ ") +
    chalk.green("lgtm config set-key") +
    chalk.yellow(" --provider openai --key ") +
    chalk.dim("sk-...") +
    "\n" +
    chalk.dim("$ ") +
    chalk.green("lgtm review");

  console.log(
    "\n" +
      boxen(chalk.bold("Quickstart\n\n") + qs, {
        padding: 1,
        borderStyle: "round",
        borderColor: "green",
      }),
  );

  console.log(`\n  ${chalk.dim("Website:    https://looksgoodtomeow.in")}`);
  console.log(`  ${chalk.dim("Docs:       https://looksgoodtomeow.in/docs")}`);
  console.log(
    `  ${chalk.dim("GitHub App: https://github.com/apps/tarin-lgtm/installations/new")}\n`,
  );
}

const program = new Command();

program
  .name("lgtm")
  .description(
    "LGTM — Looks Good To Meow. AI-powered code review before you push.",
  )
  .version("1.1.0")
  .helpOption(false)
  .option("-h, --help", "Show help");

program.on("--help", () => {
  printHelp();
  process.exit(0);
});

registerLogin(program);
registerLogout(program);
registerWhoami(program);
registerRepo(program);
registerConfig(program);
registerReview(program);

const args = process.argv.slice(2);
if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
  printHelp();
  process.exit(0);
}

program.parse(process.argv);
