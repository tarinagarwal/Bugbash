import { Command } from "commander";
import { isLoggedIn, readConfig, autoRefresh } from "../lib/auth";
import { getRemoteRepo, getDiff, getBranchName, hasChanges } from "../lib/git";
import api from "../lib/api";
import { error, success, separator, info } from "../utils/output";
import chalk from "chalk";
import ora from "ora";

const SEVERITY_COLOR: Record<string, chalk.Chalk> = {
  critical: chalk.bgRed.white,
  high: chalk.red,
  medium: chalk.yellow,
  low: chalk.cyan,
  info: chalk.dim,
};

const VERDICT_COLOR: Record<string, chalk.Chalk> = {
  approve: chalk.green,
  request_changes: chalk.yellow,
  block: chalk.red,
};

async function runLocalReview(opts: { staged: boolean }) {
  // Pre-flight checks
  if (!isLoggedIn()) {
    error("Not logged in. Run: lgtm login");
    return;
  }

  const repo = getRemoteRepo();
  if (!repo) {
    error(
      "Not inside a GitHub repo directory.\n" +
        "  Navigate to a directory with a GitHub remote and try again.",
    );
    return;
  }

  // Check repo status
  let status: any;
  try {
    const res = await api.get(`/repos/installation-status?repo=${repo}`);
    status = res.data;
  } catch (err: any) {
    const msg = err.response?.data?.error || err.message || "";
    error(
      `Could not check repo status for "${repo}".\n` +
        `  ${msg ? msg : "Is the server reachable? Check your connection."}\n` +
        `  Make sure the GitHub App is installed: https://github.com/apps/tarin-lgtm/installations/new`,
    );
    return;
  }

  if (!status.repoConnected) {
    error(
      `"${repo}" is not connected to LGTM.\n` +
        `  Step 1: Install the GitHub App: https://github.com/apps/tarin-lgtm/installations/new\n` +
        `  Step 2: Run: lgtm repo connect`,
    );
    return;
  }
  if (status.indexStatus !== "ready") {
    error(
      `"${repo}" hasn't been indexed yet. LGTM needs to understand your codebase first.\n` +
        `  Run: lgtm repo index`,
    );
    return;
  }

  // Check AI config
  try {
    const meRes = await api.get("/auth/me");
    const user = meRes.data.user ?? meRes.data;
    if (!user.aiConfig?.defaultProvider) {
      error(
        "No AI provider configured.\n" +
          "  You need an API key from OpenAI or Google Gemini to run reviews.\n" +
          "  Run: lgtm config set-key --provider openai --key YOUR_KEY\n" +
          "  Or:  lgtm config set-key --provider gemini --key YOUR_KEY",
      );
      return;
    }

    // Validate the saved key actually works before running agents
    const validateRes = await api.post("/ai/providers/validate-saved", {
      provider: user.aiConfig.defaultProvider,
    });
    if (validateRes.data.valid === false) {
      error(
        `Your ${user.aiConfig.defaultProvider} API key is invalid or expired.\n` +
          `  Run: lgtm config set-key --provider ${user.aiConfig.defaultProvider} --key YOUR_NEW_KEY`,
      );
      return;
    }
  } catch (err: any) {
    if (err.response?.status === 401) {
      error("Session expired. Run: lgtm login");
    } else {
      error(
        "Could not verify your AI config. Check your connection and try again.",
      );
    }
    return;
  }

  // Check for changes
  if (!hasChanges(opts.staged)) {
    error(
      `No ${opts.staged ? "staged " : ""}changes detected. Make some changes first.`,
    );
    return;
  }

  const diff = getDiff(opts.staged);
  const branch = getBranchName();

  console.log(
    `\nReviewing ${opts.staged ? "staged " : ""}changes in ${chalk.bold(repo)}...\n`,
  );

  // Get token for SSE auth header
  const token = await autoRefresh();
  const cfg = readConfig()!;
  const apiUrl = cfg.apiUrl || "https://api.looksgoodtomeow.in";

  // POST to get review started, then connect SSE
  const spinners: Map<string, ReturnType<typeof ora>> = new Map();
  const agentResults: Map<
    string,
    { findings: number; durationMs: number; failed?: boolean }
  > = new Map();

  await new Promise<void>((resolve, reject) => {
    const body = JSON.stringify({
      repo,
      diff,
      baseBranch: "main",
      headBranch: branch,
      title: `Local review on ${branch}`,
    });

    // Use native fetch for SSE POST (eventsource only supports GET)
    // We'll use a raw HTTP request with streaming
    const http = apiUrl.startsWith("https")
      ? require("https")
      : require("http");
    const urlObj = new URL(`${apiUrl}/api/prs/local-review`);

    const req = http.request(
      {
        hostname: urlObj.hostname,
        port: urlObj.port || (apiUrl.startsWith("https") ? 443 : 80),
        path: urlObj.pathname,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          Accept: "text/event-stream",
          "Content-Length": Buffer.byteLength(body),
        },
      },
      (res: any) => {
        let buffer = "";

        res.on("data", (chunk: Buffer) => {
          buffer += chunk.toString();
          const parts = buffer.split("\n\n");
          buffer = parts.pop() || "";

          for (const part of parts) {
            const eventMatch = part.match(/^event: (.+)$/m);
            const dataMatch = part.match(/^data: (.+)$/m);
            if (!eventMatch || !dataMatch) continue;

            const event = eventMatch[1].trim();
            let data: any;
            try {
              data = JSON.parse(dataMatch[1]);
            } catch {
              continue;
            }

            handleEvent(event, data, spinners, agentResults);

            if (event === "review:completed") {
              // Stop synthesizer spinner before printing verdict
              const synthSp = spinners.get("synthesizer");
              if (synthSp) {
                const durationSec = (
                  (Date.now() - (synthSp as any)._startTime || 0) / 1000
                ).toFixed(1);
                synthSp.succeed(
                  `  ${padAgent("Synthesizer")} ${chalk.green("done").padEnd(20)} ${chalk.dim(`(${durationSec}s)`)}`,
                );
              }
              printFinalVerdict(data);
              resolve();
            } else if (event === "error") {
              // stop all spinners
              for (const [, sp] of spinners) sp.fail();
              error(data.message);
              resolve();
            }
          }
        });

        res.on("end", () => resolve());
        res.on("error", reject);
      },
    );

    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

function handleEvent(
  event: string,
  data: any,
  spinners: Map<string, ReturnType<typeof ora>>,
  agentResults: Map<
    string,
    { findings: number; durationMs: number; failed?: boolean }
  >,
) {
  if (event === "review:started") {
    console.log("Agents running:");
  } else if (event === "agent:started") {
    const sp = ora({
      text: chalk.dim(`  ${padAgent(data.agentType)}`),
      spinner: "dots",
    }).start();
    spinners.set(data.agentType, sp);
  } else if (event === "agent:completed") {
    const sp = spinners.get(data.agentType);
    const label = `  ${padAgent(data.agentType)} ${chalk.green(`${data.findingsCount} issue${data.findingsCount !== 1 ? "s" : ""}`).padEnd(20)} ${chalk.dim(`(${(data.durationMs / 1000).toFixed(1)}s)`)}`;
    sp ? sp.succeed(label) : console.log(chalk.green("✓") + label);
    agentResults.set(data.agentType, {
      findings: data.findingsCount,
      durationMs: data.durationMs,
    });
  } else if (event === "agent:failed") {
    const sp = spinners.get(data.agentType);
    sp
      ? sp.fail(chalk.red(`  ${padAgent(data.agentType)} failed`))
      : console.log(chalk.red(`✗  ${data.agentType} failed`));
    agentResults.set(data.agentType, {
      findings: 0,
      durationMs: 0,
      failed: true,
    });
  } else if (event === "synthesizer:started") {
    const sp = ora({
      text: chalk.dim(`  ${padAgent("Synthesizer")}`),
      spinner: "dots",
    }).start();
    (sp as any)._startTime = Date.now();
    spinners.set("synthesizer", sp);
  }
}

function printFinalVerdict(data: any) {
  separator();

  const verdictLabel = (data.verdict as string).replace("_", " ").toUpperCase();
  const colorFn = VERDICT_COLOR[data.verdict] || chalk.white;
  console.log(`Verdict:    ${colorFn(verdictLabel)}`);
  console.log(`Confidence: ${data.confidenceScore}%`);
  separator();

  if (data.severityCounts) {
    const sc = data.severityCounts;
    const parts: string[] = [];
    if (sc.critical) parts.push(chalk.bgRed.white(` ${sc.critical} critical `));
    if (sc.high) parts.push(chalk.red(`${sc.high} high`));
    if (sc.medium) parts.push(chalk.yellow(`${sc.medium} medium`));
    if (sc.low) parts.push(chalk.cyan(`${sc.low} low`));
    const total =
      (sc.critical || 0) +
      (sc.high || 0) +
      (sc.medium || 0) +
      (sc.low || 0) +
      (sc.info || 0);
    if (parts.length) {
      console.log(`\nIssues found: ${parts.join("  ")}`);
    } else {
      console.log(
        `\n${chalk.green("No issues found.")} ${chalk.dim(`(${total} total findings)`)}`,
      );
    }
  }

  if (data.topActions?.length) {
    console.log("\nTop findings:");
    for (const action of data.topActions.slice(0, 5)) {
      const sev = (action.severity || "info").toUpperCase();
      const colorFn = SEVERITY_COLOR[action.severity] || chalk.white;
      console.log(
        `  ${colorFn(sev.padEnd(8))} ${chalk.dim(action.file || "")}  ${action.message || ""}`,
      );
    }
  }

  if (data.summary) {
    console.log(`\n${chalk.dim(data.summary)}`);
  }

  if (data.reportUrl) {
    console.log(`\nFull report: ${chalk.underline(data.reportUrl)}\n`);
  } else {
    const clientUrl = getClientUrl();
    console.log(
      `\nFull report: ${chalk.underline(`${clientUrl}/review/${data.reviewId}`)}\n`,
    );
  }
}

function padAgent(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1).padEnd(18);
}

function getClientUrl(): string {
  const cfg = readConfig();
  const apiUrl = cfg?.apiUrl || "https://api.looksgoodtomeow.in";
  // If pointing at a local server, use local client dev server
  if (apiUrl.includes("localhost") || apiUrl.includes("127.0.0.1")) {
    return "http://localhost:5173";
  }
  return "https://looksgoodtomeow.in";
}

async function runPRReview(prNumber: number) {
  if (!isLoggedIn()) {
    error("Not logged in. Run: lgtm login");
    return;
  }

  const repo = getRemoteRepo();
  if (!repo) {
    error(
      "Not inside a GitHub repo directory. Navigate to a repo with a git remote first.",
    );
    return;
  }

  // Find the PR in DB
  let prs: any[];
  try {
    const res = await api.get(`/api/prs?repo=${repo}&prNumber=${prNumber}`);
    prs = res.data.prs ?? res.data;
  } catch (err: any) {
    const status = err.response?.status;
    if (status === 400) {
      error(`Repo "${repo}" is not connected to LGTM. Run: lgtm repo connect`);
    } else if (status === 404) {
      error(
        `Endpoint not found. Make sure you're running the latest CLI version.`,
      );
    } else {
      error(`Failed to fetch PRs: ${err.response?.data?.error || err.message}`);
    }
    return;
  }

  const pr = prs.find((p: any) => p.prNumber === prNumber);
  if (!pr) {
    error(
      `PR #${prNumber} not found in LGTM.\n` +
        `  Possible reasons:\n` +
        `  - The PR hasn't been synced yet. Try: lgtm repo connect --repo ${repo}\n` +
        `  - The PR number is wrong. Check on GitHub: https://github.com/${repo}/pulls\n` +
        `  - The GitHub App isn't installed on this repo: https://github.com/apps/tarin-lgtm/installations/new`,
    );
    return;
  }

  console.log(
    `\nTriggering review for PR #${prNumber} on ${chalk.bold(repo)}...\n`,
  );

  try {
    await api.post(`/api/prs/${pr._id}/review`);
  } catch (err: any) {
    const status = err.response?.status;
    const serverMsg = err.response?.data?.error || "";
    if (status === 409) {
      error(
        `PR #${prNumber} is already being reviewed. Wait for it to finish or check the dashboard.`,
      );
      info(`${getClientUrl()}/dashboard/pr/${pr._id}`);
    } else if (status === 400) {
      // Could be NOT_INDEXED or other validation
      if (err.response?.data?.code === "NOT_INDEXED") {
        error(`Codebase not indexed. Run: lgtm repo index`);
      } else {
        error(`Could not trigger review: ${serverMsg || "bad request"}`);
      }
    } else if (status === 402) {
      // Already handled by interceptor, but just in case
      error(
        `Free plan limit reached. Upgrade: https://looksgoodtomeow.in/dashboard/pricing`,
      );
    } else {
      error(`Failed to trigger review: ${serverMsg || err.message}`);
    }
    return;
  }

  success(
    `Review triggered for PR #${prNumber}. Check the dashboard for results.`,
  );
  info(`${getClientUrl()}/dashboard/pr/${pr._id}`);
}

export function registerReview(program: Command): void {
  program
    .command("review")
    .description("Review local changes with LGTM agents")
    .option("--staged", "Review only staged changes (git diff --cached)", false)
    .option("--pr <number>", "Review a specific open PR by number")
    .action(async (opts) => {
      if (opts.pr) {
        await runPRReview(parseInt(opts.pr, 10));
      } else {
        await runLocalReview({ staged: opts.staged });
      }
    });
}
