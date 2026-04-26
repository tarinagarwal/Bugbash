import { execSync } from "child_process";

function exec(cmd: string): string {
  return execSync(cmd, {
    encoding: "utf-8",
    stdio: ["pipe", "pipe", "pipe"],
  }).trim();
}

export function getRemoteRepo(): string | null {
  try {
    const url = exec("git remote get-url origin");
    // HTTPS: https://github.com/owner/repo.git
    const httpsMatch = url.match(/github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?$/);
    if (httpsMatch) return httpsMatch[1];
    return null;
  } catch {
    return null;
  }
}

export function getDiff(staged: boolean): string {
  try {
    return exec(staged ? "git diff --cached" : "git diff");
  } catch {
    return "";
  }
}

export function getBranchName(): string {
  try {
    return exec("git rev-parse --abbrev-ref HEAD");
  } catch {
    return "unknown";
  }
}

export function hasChanges(staged: boolean): boolean {
  return getDiff(staged).length > 0;
}
