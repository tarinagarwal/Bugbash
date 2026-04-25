import { Command } from "commander";
import { isLoggedIn } from "../lib/auth";
import api from "../lib/api";
import { getRemoteRepo } from "../lib/git";
import { success, error, info, separator, dim } from "../utils/output";
import { confirm } from "../utils/prompt";
import chalk from "chalk";

async function getInstallationStatus(repo: string) {
  const res = await api.get(`/repos/installation-status?repo=${repo}`);
  return res.data;
}

function repoConnect() {
  return async (opts: { repo?: string }) => {
    if (!isLoggedIn()) {
      error("Not logged in. Run: lgtm login");
      return;
    }

    const repo = opts.repo || getRemoteRepo();
    if (!repo) {
      error("Not a GitHub repo. Navigate to a GitHub repo directory first.");
      return;
    }

    console.log(`Checking GitHub App installation for ${chalk.bold(repo)}...`);
    const status = await getInstallationStatus(repo);

    if (!status.appInstalled) {
      console.log(`\ntarin-lgtm is not installed on ${repo}.\n`);
      console.log("Step 1: Install the GitHub App");
      console.log("  Opening GitHub App installation page in your browser...");
      console.log("  → https://github.com/apps/tarin-lgtm/installations/new\n");

      try {
        const open = require("open");
        await open("https://github.com/apps/tarin-lgtm/installations/new");
      } catch {
        info(
          "Could not open browser. Visit: https://github.com/apps/tarin-lgtm/installations/new",
        );
      }

      console.log(
        "  Once installed, come back here and press Enter to continue.",
      );
      await new Promise<void>((res) => {
        process.stdin.resume();
        process.stdin.setEncoding("utf8");
        process.stdin.once("data", () => {
          process.stdin.pause();
          res();
        });
        process.stdout.write("  Waiting... (press Enter when done) ");
      });

      // Poll for installation
      let installed = false;
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const s = await getInstallationStatus(repo);
        if (s.appInstalled) {
          installed = true;
          break;
        }
        process.stdout.write(".");
      }
      console.log();

      if (!installed) {
        error(
          "GitHub App installation not detected after 60 seconds.\n" +
            "  Make sure you installed the app on the correct account/org.\n" +
            "  Install here: https://github.com/apps/tarin-lgtm/installations/new\n" +
            "  Then run: lgtm repo connect",
        );
        return;
      }
      success("GitHub App installed successfully\n");
    } else {
      success("GitHub App already installed");
    }

    if (status.repoConnected) {
      success(`${repo} is already connected to LGTM`);
      return;
    }

    console.log(`Step 2: Connecting ${repo} to LGTM...`);
    try {
      await api.post("/repos/connect", { fullName: repo });
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message;
      error(`Failed to connect repo: ${msg}`);
      if (msg?.includes("not found") || msg?.includes("installation")) {
        info(
          "Make sure the GitHub App is installed: https://github.com/apps/tarin-lgtm/installations/new",
        );
      }
      return;
    }
    success("Repo connected successfully\n");
    info("Next steps:");
    info("  1. Index your repo:  lgtm repo index");
    info(
      "  2. Add an AI key:    lgtm config set-key --provider openai --key sk-...",
    );
    info("  3. Run a review:     lgtm review\n");
    info(`Dashboard: https://looksgoodtomeow.in/dashboard/repos`);
  };
}

async function repoStatus(opts: { repo?: string }) {
  if (!isLoggedIn()) {
    error("Not logged in. Run: lgtm login");
    return;
  }

  const repo = opts.repo || getRemoteRepo();
  if (!repo) {
    error("Not a GitHub repo. Navigate to a GitHub repo directory first.");
    return;
  }

  const status = await getInstallationStatus(repo);

  console.log(`\nRepo:        ${chalk.bold(repo)}`);
  console.log(
    `Connected:   ${status.repoConnected ? chalk.green("✓ Yes") : chalk.red("✗ Not connected  →  Run: lgtm repo connect")}`,
  );
  console.log(
    `GitHub App:  ${status.appInstalled ? chalk.green("✓ Installed") : chalk.red("✗ Not installed  →  Run: lgtm repo connect")}`,
  );

  const idxLabel =
    status.indexStatus === "ready"
      ? chalk.green(
          `✓ Ready${status.lastIndexedAt ? ` (last indexed ${new Date(status.lastIndexedAt).toLocaleString()})` : ""}`,
        )
      : chalk.red("✗ Not indexed    →  Run: lgtm repo index");
  console.log(`Index:       ${idxLabel}`);
  console.log(
    `Auto-review: ${status.autoReview ? chalk.green("✓ Enabled") : chalk.yellow("○ Disabled")}`,
  );
  console.log(
    `Provider:    ${status.provider || "not configured"} / ${status.model || "not configured"}\n`,
  );
}

async function repoList() {
  if (!isLoggedIn()) {
    error("Not logged in. Run: lgtm login");
    return;
  }

  const res = await api.get("/repos");
  const repos: any[] = res.data.repos ?? res.data;

  if (!repos.length) {
    info("No repos connected. Run: lgtm repo connect");
    return;
  }

  console.log("\nConnected repos:");
  for (const r of repos) {
    const idxStatus = r.indexStatus || r.repoContext?.indexStatus || "unknown";
    const autoReview = r.settings?.autoReview ?? r.autoReview;
    const idx =
      idxStatus === "ready"
        ? chalk.green("✓ indexed")
        : chalk.red("✗ not indexed");
    const ar = autoReview
      ? chalk.green("auto-review: on")
      : chalk.dim("auto-review: off");
    console.log(
      `  ${chalk.bold((r.fullName || r.name || "").padEnd(35))} ${idx.padEnd(20)} ${ar}`,
    );
  }
  console.log();
}

async function repoDisconnect(opts: { repo?: string }) {
  if (!isLoggedIn()) {
    error("Not logged in. Run: lgtm login");
    return;
  }

  const repo = opts.repo || getRemoteRepo();
  if (!repo) {
    error("Not a GitHub repo. Navigate to a GitHub repo directory first.");
    return;
  }

  const status = await getInstallationStatus(repo);
  if (!status.repoConnected) {
    error(`${repo} is not connected.`);
    return;
  }

  const ok = await confirm(`Disconnect ${repo} from LGTM?`);
  if (!ok) return;

  try {
    await api.delete(`/repos/${status.repoId}`);
  } catch (err: any) {
    error(`Failed to disconnect: ${err.response?.data?.error || err.message}`);
    return;
  }
  success("Repo disconnected");
}

async function repoIndex(opts: { repo?: string }) {
  if (!isLoggedIn()) {
    error("Not logged in. Run: lgtm login");
    return;
  }

  const repo = opts.repo || getRemoteRepo();
  if (!repo) {
    error("Not a GitHub repo. Navigate to a GitHub repo directory first.");
    return;
  }

  const status = await getInstallationStatus(repo);
  if (!status.repoConnected) {
    error("Repo not connected. Run: lgtm repo connect");
    return;
  }

  console.log(`Indexing ${chalk.bold(repo)}...`);

  // Trigger indexing
  try {
    await api.post(`/repos/${status.repoId}/index`);
  } catch (err: any) {
    const msg = err.response?.data?.error || err.message;
    error(`Failed to start indexing: ${msg}`);
    return;
  }

  // Poll for completion
  const start = Date.now();
  let lastStatus = "";
  while (true) {
    await new Promise((r) => setTimeout(r, 2000));
    const s = await getInstallationStatus(repo);

    if (s.indexStatus !== lastStatus) {
      lastStatus = s.indexStatus;
      if (s.indexStatus === "indexing") {
        process.stdout.write("  Indexing in progress...\r");
      }
    }

    if (s.indexStatus === "ready") {
      const elapsed = Math.round((Date.now() - start) / 1000);
      console.log();
      success(`Repo indexed successfully (${elapsed}s)`);
      break;
    }

    if (s.indexStatus === "failed") {
      error("Indexing failed. Check server logs.");
      break;
    }

    if (Date.now() - start > 5 * 60 * 1000) {
      error("Indexing timed out. Try again.");
      break;
    }
  }
}

export function registerRepo(program: Command): void {
  const repo = program.command("repo").description("Manage connected repos");

  repo
    .command("connect")
    .description("Connect current repo to LGTM")
    .option(
      "--repo <owner/repo>",
      "Specify repo (default: detected from git remote)",
    )
    .action(repoConnect());

  repo
    .command("status")
    .description("Show connection and index status for current repo")
    .option("--repo <owner/repo>", "Specify repo")
    .action(repoStatus);

  repo.command("list").description("List all connected repos").action(repoList);

  repo
    .command("disconnect")
    .description("Disconnect current repo from LGTM")
    .option("--repo <owner/repo>", "Specify repo")
    .action(repoDisconnect);

  repo
    .command("index")
    .description("Index current repo for context-aware reviews")
    .option("--repo <owner/repo>", "Specify repo")
    .action(repoIndex);
}
