import { isLoggedIn } from "./auth";
import { getRemoteRepo } from "./git";
import api from "./api";
import { error } from "../utils/output";

export interface PreflightResult {
  repo: string;
  repoId: string;
  indexStatus: string;
}

/**
 * Runs standard pre-flight checks for commands that need a connected + indexed repo.
 * Exits the process with a helpful message on any failure.
 */
export async function preflight(
  opts: { needsIndex?: boolean } = {},
): Promise<PreflightResult> {
  if (!isLoggedIn()) {
    error("Not logged in. Run: lgtm login");
    process.exit(1);
  }

  const repo = getRemoteRepo();
  if (!repo) {
    error("Not a GitHub repo. Navigate to a GitHub repo directory first.");
    process.exit(1);
  }

  let status: any;
  try {
    const res = await api.get(`/repos/installation-status?repo=${repo}`);
    status = res.data;
  } catch (err: any) {
    error(`Could not check repo status: ${err.message}`);
    process.exit(1);
  }

  if (!status.repoConnected) {
    error("Repo not connected. Run: lgtm repo connect");
    process.exit(1);
  }

  if (opts.needsIndex && status.indexStatus !== "ready") {
    error("Repo not indexed. Run: lgtm repo index");
    process.exit(1);
  }

  return {
    repo,
    repoId: status.repoId,
    indexStatus: status.indexStatus,
  };
}
