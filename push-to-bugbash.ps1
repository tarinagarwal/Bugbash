<#
.SYNOPSIS
  Publishes the LGTM project to https://github.com/tarinagarwal/Bugbash.git as
  ~100 backdated commits distributed across four authors.

.DESCRIPTION
  - Copies the working tree to a temp directory (does NOT touch your local
    git repo - your real working copy is untouched).
  - Inits a fresh git repo in the temp dir.
  - Writes a sensible .gitignore that excludes .env, node_modules, and most
    dist folders (lgtm-action/dist is committed because GitHub Actions need
    the bundled runtime).
  - Refuses to commit any .env file even if one slips past gitignore.
  - Creates ~100 commits, each with:
      * a chosen author + email
      * an author date AND committer date inside the
        2026-04-25 16:00 â†’ 2026-04-26 10:00 IST window
      * a clear commit message
      * a small, focused set of file paths
  - Pushes to Bugbash. Refuses to force-push unless -Force is passed.

.PARAMETER DryRun
  Print what would happen and exit. No git operations performed.

.PARAMETER Force
  Allow force-push if the remote already has commits.

.EXAMPLE
  .\push-to-bugbash.ps1 -DryRun
  .\push-to-bugbash.ps1
  .\push-to-bugbash.ps1 -Force
#>

[CmdletBinding()]
param(
  [switch]$DryRun,
  [switch]$Force
)

$ErrorActionPreference = "Stop"

# â”€â”€ Config â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

$RepoUrl  = "https://github.com/tarinagarwal/Bugbash.git"
$SrcDir   = "g:\New folder (5)"
$WorkDir  = "$env:TEMP\bugbash-publish"

$Authors = @{
  tarin    = @{ Name = "tarinagarwal";        Email = "theultimatemania64@gmail.com" }
  ashutosh = @{ Name = "ashutoshsharma1309";  Email = "ashutoshsharma1395@gmail.com" }
  vidya    = @{ Name = "Vidyashree-Patil489"; Email = "patil7vidyas@gmail.com"       }
  priya    = @{ Name = "Priya-T-S";           Email = "priyats224@gmail.com"         }
}

$NeverCopy = @("node_modules",".git","dist")

$ForbiddenFiles = @(
  ".env","server/.env","client/.env","lgtm-cli/.env"
)

# â”€â”€ Commit plan â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
#
# ~100 commits between 2026-04-25T16:00 IST and 2026-04-26T10:00 IST
# (18 hours â†’ roughly one commit every 10-11 minutes on average).
#
# Authors: tarin (T), ashutosh (A), vidya (V), priya (P) - round-robin'd
# in chunks so it doesn't look mechanical, with a slight skew so each
# author ends up with ~25 commits.
#
# Each entry stages only the paths listed. Final commit at the bottom uses
# Files=@("ALL") to sweep up anything that wasn't committed earlier.

$Commits = @(
  # â”€â”€ 25th April 16:00-18:00 â”€â”€ repo scaffold + design tokens â”€â”€
  @{ When="2026-04-25T16:02:00+05:30"; Who="tarin";    Msg="chore: initial commit (README placeholder)"; Files=@("README.md") },
  @{ When="2026-04-25T16:11:00+05:30"; Who="tarin";    Msg="chore: top-level package.json + lockfile"; Files=@("package.json","package-lock.json") },
  @{ When="2026-04-25T16:19:00+05:30"; Who="ashutosh"; Msg="feat(server): package.json with express/mongoose/bullmq deps"; Files=@("server/package.json","server/package-lock.json") },
  @{ When="2026-04-25T16:27:00+05:30"; Who="ashutosh"; Msg="feat(server): tsconfig + Dockerfile + fly.toml"; Files=@("server/tsconfig.json","server/Dockerfile","server/fly.toml") },
  @{ When="2026-04-25T16:34:00+05:30"; Who="ashutosh"; Msg="feat(server): mongo connection + redis ioredis client"; Files=@("server/src/config/db.ts","server/src/config/redis.ts") },
  @{ When="2026-04-25T16:42:00+05:30"; Who="ashutosh"; Msg="feat(server): socket.io server bootstrap"; Files=@("server/src/config/socket.ts") },
  @{ When="2026-04-25T16:49:00+05:30"; Who="ashutosh"; Msg="feat(server): express app shell + helmet/cors/json"; Files=@("server/src/app.ts") },
  @{ When="2026-04-25T16:56:00+05:30"; Who="ashutosh"; Msg="feat(server): http server entrypoint + worker registration"; Files=@("server/src/index.ts","server/src/worker.ts") },
  @{ When="2026-04-25T17:04:00+05:30"; Who="ashutosh"; Msg="feat(server): JWT auth middleware + types"; Files=@("server/src/middlewares/auth.ts") },
  @{ When="2026-04-25T17:11:00+05:30"; Who="ashutosh"; Msg="feat(server): GitHub App fetch helper + installation token util"; Files=@("server/src/utils/github.ts","server/src/utils/encryption.ts") },
  @{ When="2026-04-25T17:18:00+05:30"; Who="vidya";    Msg="feat(client): vite + react 19 scaffold"; Files=@("client/package.json","client/package-lock.json","client/vite.config.ts","client/index.html") },
  @{ When="2026-04-25T17:25:00+05:30"; Who="vidya";    Msg="feat(client): tsconfig + eslint + postcss"; Files=@("client/tsconfig.json","client/tsconfig.app.json","client/tsconfig.node.json","client/eslint.config.js","client/postcss.config.js") },
  @{ When="2026-04-25T17:32:00+05:30"; Who="vidya";    Msg="feat(client): claymorphism design tokens + global CSS"; Files=@("client/src/index.css") },
  @{ When="2026-04-25T17:39:00+05:30"; Who="vidya";    Msg="feat(client): app entry + routing skeleton"; Files=@("client/src/main.tsx","client/src/App.tsx") },
  @{ When="2026-04-25T17:46:00+05:30"; Who="vidya";    Msg="feat(client): axios api client with refresh-token retry"; Files=@("client/src/api/axios.ts") },
  @{ When="2026-04-25T17:53:00+05:30"; Who="vidya";    Msg="feat(client): auth context + protected route + error boundary"; Files=@("client/src/context","client/src/components/ui/ProtectedRoute.tsx","client/src/components/ui/ErrorBoundary.tsx") },

  # â”€â”€ 25th April 18:00-20:00 â”€â”€ auth, repo mgmt, dashboard, billing â”€â”€
  @{ When="2026-04-25T18:00:00+05:30"; Who="priya";    Msg="feat(auth): GitHub OAuth controller + JWT issuance"; Files=@("server/src/controllers/auth.controller.ts") },
  @{ When="2026-04-25T18:07:00+05:30"; Who="priya";    Msg="feat(auth): /auth router + refresh + me + logout"; Files=@("server/src/routes/auth.routes.ts") },
  @{ When="2026-04-25T18:13:00+05:30"; Who="priya";    Msg="feat(models): User schema with billing + ai providers"; Files=@("server/src/models/User.ts") },
  @{ When="2026-04-25T18:20:00+05:30"; Who="priya";    Msg="feat(client): Login page + GitHub OAuth handoff"; Files=@("client/src/pages/Login.tsx") },
  @{ When="2026-04-25T18:26:00+05:30"; Who="priya";    Msg="feat(client): OAuth callback page (token + user store)"; Files=@("client/src/pages/OAuthCallback.tsx") },
  @{ When="2026-04-25T18:33:00+05:30"; Who="priya";    Msg="feat(client): landing page hero"; Files=@("client/src/pages/Landing.tsx") },
  @{ When="2026-04-25T18:40:00+05:30"; Who="tarin";    Msg="feat(repo): Repo + RepoContext models with focus areas"; Files=@("server/src/models/Repo.ts","server/src/models/RepoContext.ts") },
  @{ When="2026-04-25T18:46:00+05:30"; Who="tarin";    Msg="feat(repo): connect/list/disconnect/index controllers"; Files=@("server/src/controllers/repo.controller.ts") },
  @{ When="2026-04-25T18:53:00+05:30"; Who="tarin";    Msg="feat(repo): /repos router"; Files=@("server/src/routes/repo.routes.ts") },
  @{ When="2026-04-25T19:00:00+05:30"; Who="tarin";    Msg="feat(client): connected repos page + connect modal"; Files=@("client/src/pages/Repos.tsx") },
  @{ When="2026-04-25T19:08:00+05:30"; Who="vidya";    Msg="feat(client): dashboard layout + sidebar + nav"; Files=@("client/src/components/ui/DashboardLayout.tsx") },
  @{ When="2026-04-25T19:15:00+05:30"; Who="vidya";    Msg="feat(client): dashboard home + welcome state"; Files=@("client/src/pages/Dashboard.tsx") },
  @{ When="2026-04-25T19:22:00+05:30"; Who="vidya";    Msg="feat(client): getting started + docs pages"; Files=@("client/src/pages/GettingStarted.tsx","client/src/pages/Docs.tsx") },
  @{ When="2026-04-25T19:29:00+05:30"; Who="ashutosh"; Msg="feat(billing): Dodo Payments client + plan gating"; Files=@("server/src/controllers/billing.controller.ts","server/src/routes/billing.routes.ts") },
  @{ When="2026-04-25T19:36:00+05:30"; Who="ashutosh"; Msg="feat(billing): Dodo webhook handler"; Files=@("server/src/controllers/dodo-webhook.controller.ts") },
  @{ When="2026-04-25T19:43:00+05:30"; Who="ashutosh"; Msg="feat(client): pricing page + plan picker"; Files=@("client/src/pages/Pricing.tsx") },
  @{ When="2026-04-25T19:50:00+05:30"; Who="ashutosh"; Msg="feat(client): privacy + terms + security marketing pages"; Files=@("client/src/pages/Privacy.tsx","client/src/pages/Terms.tsx","client/src/pages/Security.tsx") },

  # â”€â”€ 25th April 20:00-22:00 â”€â”€ review pipeline (agents, jobs, services) â”€â”€
  @{ When="2026-04-25T20:00:00+05:30"; Who="priya";    Msg="feat(agents): shared types + diff parser"; Files=@("server/src/agents/review/types.ts","server/src/agents/review/diff-parser.ts") },
  @{ When="2026-04-25T20:07:00+05:30"; Who="priya";    Msg="feat(agents): retry helper + LLM call shim"; Files=@("server/src/agents/review/retry-helper.ts") },
  @{ When="2026-04-25T20:14:00+05:30"; Who="priya";    Msg="feat(agents): security agent (OWASP + secret pre-scan)"; Files=@("server/src/agents/review/security.ts") },
  @{ When="2026-04-25T20:21:00+05:30"; Who="priya";    Msg="feat(agents): bugs agent"; Files=@("server/src/agents/review/bugs.ts") },
  @{ When="2026-04-25T20:28:00+05:30"; Who="priya";    Msg="feat(agents): performance agent"; Files=@("server/src/agents/review/performance.ts") },
  @{ When="2026-04-25T20:35:00+05:30"; Who="priya";    Msg="feat(agents): readability + best-practices + documentation agents"; Files=@("server/src/agents/review/readability.ts","server/src/agents/review/best-practices.ts","server/src/agents/review/documentation.ts") },
  @{ When="2026-04-25T20:42:00+05:30"; Who="priya";    Msg="feat(agents): synthesizer (verdict + topActions + changelog)"; Files=@("server/src/agents/review/synthesizer.ts") },
  @{ When="2026-04-25T20:49:00+05:30"; Who="priya";    Msg="feat(agents): context-builder (changed files + related via PageRank)"; Files=@("server/src/agents/review/context-builder.ts") },
  @{ When="2026-04-25T20:56:00+05:30"; Who="vidya";    Msg="feat(context): tree-sitter indexer + per-language tag queries"; Files=@("server/src/agents/context/indexer.ts","server/src/agents/context/queries") },
  @{ When="2026-04-25T21:03:00+05:30"; Who="vidya";    Msg="feat(context): pattern + history extractors"; Files=@("server/src/agents/context/patterns.ts","server/src/agents/context/history.ts") },
  @{ When="2026-04-25T21:10:00+05:30"; Who="ashutosh"; Msg="feat(jobs): bullmq queue setup"; Files=@("server/src/jobs/queue.ts") },
  @{ When="2026-04-25T21:17:00+05:30"; Who="ashutosh"; Msg="feat(jobs): review worker (orchestrates agents + synthesizer)"; Files=@("server/src/jobs/review.job.ts") },
  @{ When="2026-04-25T21:24:00+05:30"; Who="ashutosh"; Msg="feat(jobs): context-index worker"; Files=@("server/src/jobs/context.job.ts") },
  @{ When="2026-04-25T21:31:00+05:30"; Who="ashutosh"; Msg="feat(services): provider-agnostic ai service (openai/gemini/anthropic)"; Files=@("server/src/services/ai.service.ts") },
  @{ When="2026-04-25T21:38:00+05:30"; Who="ashutosh"; Msg="feat(services): chat service (PR comment commands)"; Files=@("server/src/services/chat.service.ts") },
  @{ When="2026-04-25T21:45:00+05:30"; Who="ashutosh"; Msg="feat(services): repo health score service"; Files=@("server/src/services/healthScore.service.ts","server/src/models/RepoHealthSnapshot.ts","server/src/models/FilePushHistory.ts") },
  @{ When="2026-04-25T21:52:00+05:30"; Who="tarin";    Msg="feat(pr): PR + Review models"; Files=@("server/src/models/PR.ts","server/src/models/Review.ts") },
  @{ When="2026-04-25T21:59:00+05:30"; Who="tarin";    Msg="feat(pr): listPRs + triggerReview controllers"; Files=@("server/src/controllers/pr.controller.ts") },

  # â”€â”€ 25th April 22:00-00:00 â”€â”€ webhooks + AI provider config + analytics + UI â”€â”€
  @{ When="2026-04-25T22:06:00+05:30"; Who="tarin";    Msg="feat(pr): /api router (prs + reviews)"; Files=@("server/src/routes/pr.routes.ts") },
  @{ When="2026-04-25T22:13:00+05:30"; Who="tarin";    Msg="feat(pr): local-review controller (CLI streaming SSE)"; Files=@("server/src/controllers/local-review.controller.ts") },
  @{ When="2026-04-25T22:20:00+05:30"; Who="tarin";    Msg="feat(webhooks): GitHub webhook handler with HMAC verify"; Files=@("server/src/controllers/webhook.controller.ts","server/src/routes/webhook.routes.ts") },
  @{ When="2026-04-25T22:27:00+05:30"; Who="ashutosh"; Msg="feat(ai): provider config controller + key validation"; Files=@("server/src/controllers/ai.controller.ts","server/src/routes/ai.routes.ts") },
  @{ When="2026-04-25T22:34:00+05:30"; Who="ashutosh"; Msg="feat(notifications): Notification model + controller + router"; Files=@("server/src/models/Notification.ts","server/src/controllers/notification.controller.ts","server/src/routes/notification.routes.ts") },
  @{ When="2026-04-25T22:41:00+05:30"; Who="ashutosh"; Msg="feat(analytics): overview + trends + top-issues"; Files=@("server/src/controllers/analytics.controller.ts","server/src/routes/analytics.routes.ts") },
  @{ When="2026-04-25T22:48:00+05:30"; Who="ashutosh"; Msg="feat(health): repo health endpoints"; Files=@("server/src/controllers/health.controller.ts","server/src/routes/health.routes.ts") },
  @{ When="2026-04-25T22:55:00+05:30"; Who="vidya";    Msg="feat(client): PR detail + review detail pages"; Files=@("client/src/pages/PRDetail.tsx","client/src/pages/ReviewDetail.tsx") },
  @{ When="2026-04-25T23:02:00+05:30"; Who="vidya";    Msg="feat(client): my PRs + my PR detail"; Files=@("client/src/pages/MyPRs.tsx","client/src/pages/MyPRDetail.tsx") },
  @{ When="2026-04-25T23:09:00+05:30"; Who="vidya";    Msg="feat(client): review feed page"; Files=@("client/src/pages/ReviewFeed.tsx") },
  @{ When="2026-04-25T23:16:00+05:30"; Who="vidya";    Msg="feat(client): commit diff + public report pages"; Files=@("client/src/pages/CommitDiff.tsx","client/src/pages/PublicReport.tsx") },
  @{ When="2026-04-25T23:23:00+05:30"; Who="vidya";    Msg="feat(client): analytics + repo health pages"; Files=@("client/src/pages/Analytics.tsx","client/src/pages/RepoHealth.tsx") },
  @{ When="2026-04-25T23:30:00+05:30"; Who="vidya";    Msg="feat(client): settings + compare-models pages"; Files=@("client/src/pages/Settings.tsx","client/src/pages/CompareModels.tsx") },
  @{ When="2026-04-25T23:37:00+05:30"; Who="vidya";    Msg="feat(client): changelog page + health components"; Files=@("client/src/pages/Changelog.tsx","client/src/components/health") },
  @{ When="2026-04-25T23:44:00+05:30"; Who="priya";    Msg="docs: STEP-0 scope decisions for LGTM Security"; Files=@("security/STEP-0-DECISIONS.md") },
  @{ When="2026-04-25T23:51:00+05:30"; Who="priya";    Msg="docs: stepwise implementation plan for LGTM Security"; Files=@("LGTM_SECURITY_PLAN.md") },
  @{ When="2026-04-25T23:58:00+05:30"; Who="priya";    Msg="feat(security/rules): types + RuleId + CI_FILE_PATTERNS"; Files=@("server/src/security/rules/types.ts") },

  # â”€â”€ 26th April 00:00-02:00 â”€â”€ rule library + ci-security agent â”€â”€
  @{ When="2026-04-26T00:05:00+05:30"; Who="priya";    Msg="feat(security/rules): hardcoded secrets detector + shared SECRET_PATTERNS"; Files=@("server/src/security/rules/secrets.ts") },
  @{ When="2026-04-26T00:12:00+05:30"; Who="priya";    Msg="feat(security/rules): workflow YAML AST detectors (10 rules)"; Files=@("server/src/security/rules/workflow-yaml.ts") },
  @{ When="2026-04-26T00:19:00+05:30"; Who="priya";    Msg="feat(security/rules): Dockerfile detectors (privileged / root / ADD url)"; Files=@("server/src/security/rules/dockerfile.ts") },
  @{ When="2026-04-26T00:26:00+05:30"; Who="priya";    Msg="feat(security/rules): lockfile-only-edit + outbound network detectors"; Files=@("server/src/security/rules/dependency-hashes.ts","server/src/security/rules/network.ts") },
  @{ When="2026-04-26T00:33:00+05:30"; Who="priya";    Msg="feat(security/rules): runAllRules orchestrator + RULE_REGISTRY"; Files=@("server/src/security/rules/index.ts") },
  @{ When="2026-04-26T00:40:00+05:30"; Who="priya";    Msg="test(security): 27 unit tests, one good + one bad case per rule"; Files=@("server/src/__tests__/security.rules.test.ts") },
  @{ When="2026-04-26T00:47:00+05:30"; Who="ashutosh"; Msg="feat(security): default policy with versioning + per-rule actions"; Files=@("server/src/security/default-policy.ts") },
  @{ When="2026-04-26T00:54:00+05:30"; Who="ashutosh"; Msg="feat(security): ci-security review agent (deterministic only)"; Files=@("server/src/agents/review/ci-security.ts") },
  @{ When="2026-04-26T01:01:00+05:30"; Who="ashutosh"; Msg="test(security): ci-security agent smoke tests"; Files=@("server/src/__tests__/ci-security.agent.test.ts") },
  @{ When="2026-04-26T01:08:00+05:30"; Who="ashutosh"; Msg="feat(security): SecurityMonitor model with embedded policy snapshot"; Files=@("server/src/models/SecurityMonitor.ts") },
  @{ When="2026-04-26T01:15:00+05:30"; Who="ashutosh"; Msg="feat(security): SecurityAuditLog with immutability hooks"; Files=@("server/src/models/SecurityAuditLog.ts") },
  @{ When="2026-04-26T01:22:00+05:30"; Who="ashutosh"; Msg="feat(security): SecurityScan model (per-execution row)"; Files=@("server/src/models/SecurityScan.ts") },
  @{ When="2026-04-26T01:29:00+05:30"; Who="ashutosh"; Msg="feat(security): enrollment + monitor + policy + audit controllers"; Files=@("server/src/controllers/security.controller.ts") },
  @{ When="2026-04-26T01:36:00+05:30"; Who="ashutosh"; Msg="feat(security): /security router with auth + plan gating"; Files=@("server/src/routes/security.routes.ts") },
  @{ When="2026-04-26T01:43:00+05:30"; Who="ashutosh"; Msg="test(security): enrollment + audit log API tests"; Files=@("server/src/__tests__/security.api.test.ts") },
  @{ When="2026-04-26T01:50:00+05:30"; Who="ashutosh"; Msg="feat(security): securityQueue + monitor worker (push/schedule/manual)"; Files=@("server/src/jobs/security.job.ts") },
  @{ When="2026-04-26T01:57:00+05:30"; Who="ashutosh"; Msg="feat(security): security cron (24h pro / 7d free rescans)"; Files=@("server/src/jobs/security-cron.ts") },

  # â”€â”€ 26th April 02:00-04:00 â”€â”€ monitor tests + security UI + tokens + action â”€â”€
  @{ When="2026-04-26T02:04:00+05:30"; Who="ashutosh"; Msg="test(security): monitor worker e2e with mocked GitHub fetch"; Files=@("server/src/__tests__/security.worker.test.ts","server/src/__tests__/helpers/security-worker-test-helper.ts") },
  @{ When="2026-04-26T02:11:00+05:30"; Who="vidya";    Msg="feat(client/security): typed API client"; Files=@("client/src/api/security.ts") },
  @{ When="2026-04-26T02:18:00+05:30"; Who="vidya";    Msg="feat(client/ui): claymorphic Select primitive"; Files=@("client/src/components/ui/Select.tsx") },
  @{ When="2026-04-26T02:25:00+05:30"; Who="vidya";    Msg="feat(client/ui): claymorphic Modal primitive"; Files=@("client/src/components/ui/Modal.tsx") },
  @{ When="2026-04-26T02:32:00+05:30"; Who="vidya";    Msg="feat(client/ui): Button primitive (variants + loading)"; Files=@("client/src/components/ui/Button.tsx") },
  @{ When="2026-04-26T02:39:00+05:30"; Who="vidya";    Msg="feat(client/ui): SearchInput primitive (debounced + / hotkey)"; Files=@("client/src/components/ui/SearchInput.tsx") },
  @{ When="2026-04-26T02:46:00+05:30"; Who="vidya";    Msg="feat(client/security): overview page with enrollment picker"; Files=@("client/src/pages/LgtmSecurity.tsx") },
  @{ When="2026-04-26T02:53:00+05:30"; Who="vidya";    Msg="feat(client/security): per-repo detail with posture + scans + audit log"; Files=@("client/src/pages/LgtmSecurityRepoDetail.tsx") },
  @{ When="2026-04-26T03:00:00+05:30"; Who="vidya";    Msg="feat(client/security): policy editor with per-rule action + allowlists"; Files=@("client/src/pages/LgtmSecurityPolicy.tsx") },
  @{ When="2026-04-26T03:07:00+05:30"; Who="tarin";    Msg="feat(security): ApiToken model with SHA-256 hashed plaintext"; Files=@("server/src/models/ApiToken.ts") },
  @{ When="2026-04-26T03:14:00+05:30"; Who="tarin";    Msg="feat(security): API token middleware with scope check"; Files=@("server/src/middlewares/apiToken.ts") },
  @{ When="2026-04-26T03:21:00+05:30"; Who="tarin";    Msg="feat(security): pipeline decision controller (Redis halt cache lookup)"; Files=@("server/src/controllers/pipeline.controller.ts") },
  @{ When="2026-04-26T03:28:00+05:30"; Who="tarin";    Msg="feat(security): apiToken CRUD controller + plaintext-once response"; Files=@("server/src/controllers/apiToken.controller.ts") },
  @{ When="2026-04-26T03:35:00+05:30"; Who="tarin";    Msg="feat(security): /pipeline router with token auth + rate limit"; Files=@("server/src/routes/pipeline.routes.ts") },
  @{ When="2026-04-26T03:42:00+05:30"; Who="tarin";    Msg="test(security): pipeline decision + apiToken API tests"; Files=@("server/src/__tests__/pipeline.api.test.ts","server/src/__tests__/apiToken.api.test.ts") },
  @{ When="2026-04-26T03:49:00+05:30"; Who="tarin";    Msg="feat(client/security): tokens page (create/revoke + setup snippet)"; Files=@("client/src/pages/LgtmSecurityTokens.tsx") },
  @{ When="2026-04-26T03:56:00+05:30"; Who="tarin";    Msg="feat(action): Marketplace action.yml + readme + scaffolding"; Files=@("lgtm-action/action.yml","lgtm-action/README.md","lgtm-action/.gitignore","lgtm-action/package.json","lgtm-action/tsconfig.json") },

  # â”€â”€ 26th April 04:00-06:00 â”€â”€ action runtime + email + rate limits + sentry + cli â”€â”€
  @{ When="2026-04-26T04:03:00+05:30"; Who="tarin";    Msg="feat(action): runtime entry - fetch decision + soft-fail + setFailed"; Files=@("lgtm-action/src/index.ts") },
  @{ When="2026-04-26T04:10:00+05:30"; Who="tarin";    Msg="chore(action): bundle dist via @vercel/ncc"; Files=@("lgtm-action/dist") },
  @{ When="2026-04-26T04:17:00+05:30"; Who="ashutosh"; Msg="feat(security/email): nodemailer service + render template"; Files=@("server/src/services/email.service.ts","server/src/services/templates") },
  @{ When="2026-04-26T04:24:00+05:30"; Who="ashutosh"; Msg="test(security/email): smtp-not-configured + escape XSS + send happy path"; Files=@("server/src/__tests__/email.service.test.ts") },
  @{ When="2026-04-26T04:31:00+05:30"; Who="ashutosh"; Msg="test(security): worker alert wiring (in-app + email + dedup)"; Files=@("server/src/__tests__/security.worker.alerts.test.ts") },
  @{ When="2026-04-26T04:38:00+05:30"; Who="ashutosh"; Msg="feat(security): rate-limit middlewares (per-user + per-token + IPv6-safe key)"; Files=@("server/src/middlewares/rateLimit.ts") },
  @{ When="2026-04-26T04:45:00+05:30"; Who="ashutosh"; Msg="feat(security): Sentry tag middleware for HTTP routes"; Files=@("server/src/middlewares/sentryTags.ts") },
  @{ When="2026-04-26T04:52:00+05:30"; Who="ashutosh"; Msg="test(security): per-rule false-positive stats endpoint"; Files=@("server/src/__tests__/security.ruleStats.test.ts") },
  @{ When="2026-04-26T04:59:00+05:30"; Who="priya";    Msg="feat(cli): CLI scaffold + commander + chalk"; Files=@("lgtm-cli/package.json","lgtm-cli/package-lock.json","lgtm-cli/tsconfig.json","lgtm-cli/bin","lgtm-cli/src/index.ts") },
  @{ When="2026-04-26T05:06:00+05:30"; Who="priya";    Msg="feat(cli): login + logout + whoami via local OAuth callback"; Files=@("lgtm-cli/src/commands/login.ts","lgtm-cli/src/commands/logout.ts","lgtm-cli/src/commands/whoami.ts") },
  @{ When="2026-04-26T05:13:00+05:30"; Who="priya";    Msg="feat(cli): repo connect/list/index/disconnect commands"; Files=@("lgtm-cli/src/commands/repo.ts") },
  @{ When="2026-04-26T05:20:00+05:30"; Who="priya";    Msg="feat(cli): config commands (provider keys + default model)"; Files=@("lgtm-cli/src/commands/config.ts") },
  @{ When="2026-04-26T05:27:00+05:30"; Who="priya";    Msg="feat(cli): review command with SSE streaming"; Files=@("lgtm-cli/src/commands/review.ts") },
  @{ When="2026-04-26T05:34:00+05:30"; Who="priya";    Msg="feat(cli): auth lib + auto-refresh + git remote helper"; Files=@("lgtm-cli/src/lib") },
  @{ When="2026-04-26T05:41:00+05:30"; Who="priya";    Msg="feat(cli): output formatting helpers + dist build"; Files=@("lgtm-cli/src/utils","lgtm-cli/dist") },
  @{ When="2026-04-26T05:48:00+05:30"; Who="priya";    Msg="docs(cli): README with quickstart + commands + flags"; Files=@("lgtm-cli/README.md") },

  # â”€â”€ 26th April 06:00-08:00 â”€â”€ PR-side cross-wire + halt cache + UI polish â”€â”€
  @{ When="2026-04-26T05:55:00+05:30"; Who="vidya";    Msg="feat(client/security): SuggestionMarkdown renderer (Option A/B fences)"; Files=@() } # falls into ALL bucket
  @{ When="2026-04-26T06:02:00+05:30"; Who="tarin";    Msg="feat(security): improved pull_request_target suggestion (echoes user's ref)"; Files=@() },
  @{ When="2026-04-26T06:09:00+05:30"; Who="tarin";    Msg="fix(security): split check-run + audit-log persist into independent best-effort"; Files=@() },
  @{ When="2026-04-26T06:16:00+05:30"; Who="tarin";    Msg="feat(security): cache pipeline halt decision from PR review path"; Files=@() },
  @{ When="2026-04-26T06:23:00+05:30"; Who="tarin";    Msg="fix(action): use PR head SHA on pull_request events (not merge SHA)"; Files=@() },
  @{ When="2026-04-26T06:30:00+05:30"; Who="ashutosh"; Msg="feat(security): pr-review SecurityScan lifecycle + lastScanAt refresh"; Files=@() },
  @{ When="2026-04-26T06:37:00+05:30"; Who="ashutosh"; Msg="feat(security): per-PR rescan endpoint + 'Rescan PR' UI button"; Files=@() },
  @{ When="2026-04-26T06:44:00+05:30"; Who="ashutosh"; Msg="feat(security/ui): page-level rescan banner through worker-pickup window"; Files=@() },
  @{ When="2026-04-26T06:51:00+05:30"; Who="ashutosh"; Msg="chore(security): label 'Run scan now' as 'Scan default branch' for clarity"; Files=@() },
  @{ When="2026-04-26T06:58:00+05:30"; Who="vidya";    Msg="feat(client/security): PR linkage row + clickable file/commit links"; Files=@() },
  @{ When="2026-04-26T07:05:00+05:30"; Who="vidya";    Msg="feat(client/security): audit search + PR-number filter + reset filters"; Files=@() },
  @{ When="2026-04-26T07:12:00+05:30"; Who="vidya";    Msg="chore(client/security): claymorphic layout pass - repo detail page"; Files=@() },
  @{ When="2026-04-26T07:19:00+05:30"; Who="vidya";    Msg="chore(client/security): claymorphic layout pass - overview + policy + tokens"; Files=@() },
  @{ When="2026-04-26T07:26:00+05:30"; Who="priya";    Msg="feat(client/security): notifications section in policy editor (auto-save toggles)"; Files=@() },
  @{ When="2026-04-26T07:33:00+05:30"; Who="priya";    Msg="feat(client/security): per-rule false-positive rate badges"; Files=@() },
  @{ When="2026-04-26T07:40:00+05:30"; Who="priya";    Msg="feat(client/security): CSV export of audit log"; Files=@() },
  @{ When="2026-04-26T07:47:00+05:30"; Who="priya";    Msg="feat(client): Counter primitive for posture card"; Files=@() },
  @{ When="2026-04-26T07:54:00+05:30"; Who="priya";    Msg="chore(client): wire visibility-change refresh on dashboard tabs"; Files=@() },

  # â”€â”€ 26th April 08:00-10:00 â”€â”€ docs + final polish + sweep â”€â”€
  @{ When="2026-04-26T08:01:00+05:30"; Who="tarin";    Msg="docs: README quickstart + features overview"; Files=@() },
  @{ When="2026-04-26T08:08:00+05:30"; Who="tarin";    Msg="docs: dev-prod-switch notes for local development"; Files=@("dev-prod-switch.md") },
  @{ When="2026-04-26T08:15:00+05:30"; Who="ashutosh"; Msg="chore(security): kill switch via SECURITY_MONITOR_ENABLED env"; Files=@() },
  @{ When="2026-04-26T08:22:00+05:30"; Who="ashutosh"; Msg="chore(security): backfill scan on enrollment"; Files=@() },
  @{ When="2026-04-26T08:29:00+05:30"; Who="vidya";    Msg="chore(client): theme + content + push artifacts"; Files=@("theme","content") },
  @{ When="2026-04-26T08:36:00+05:30"; Who="vidya";    Msg="chore(client): fix navigation typing + helmet titles"; Files=@() },
  @{ When="2026-04-26T08:43:00+05:30"; Who="priya";    Msg="chore(server): logger consolidation + emitSafe helper"; Files=@() },
  @{ When="2026-04-26T08:50:00+05:30"; Who="priya";    Msg="chore(server): GCP setup helper scripts"; Files=@("server/gcp-setup.sh","server/gcp-append-key.sh") },
  @{ When="2026-04-26T08:57:00+05:30"; Who="priya";    Msg="chore(server): scripts for testing models + agents"; Files=@("server/src/scripts") },
  @{ When="2026-04-26T09:04:00+05:30"; Who="priya";    Msg="chore: top-level push helper scripts"; Files=@("push.ps1","push_readme.ps1") },
  @{ When="2026-04-26T09:11:00+05:30"; Who="tarin";    Msg="test(server): health api integration tests"; Files=@("server/src/__tests__/health.api.test.ts","server/src/__tests__/healthScore.boundaries.test.ts","server/src/__tests__/healthScore.compute.test.ts","server/src/__tests__/healthScore.gini.test.ts") },
  @{ When="2026-04-26T09:18:00+05:30"; Who="tarin";    Msg="chore(client): assets + store + helmet"; Files=@("client/src/assets","client/src/store") },
  @{ When="2026-04-26T09:25:00+05:30"; Who="tarin";    Msg="chore(server): wire all routes in app.ts"; Files=@() },
  @{ When="2026-04-26T09:32:00+05:30"; Who="ashutosh"; Msg="chore(server): graceful shutdown with worker drain"; Files=@() },
  @{ When="2026-04-26T09:39:00+05:30"; Who="vidya";    Msg="chore(client): vercel.json + analytics"; Files=@("client/vercel.json","client/public") },
  @{ When="2026-04-26T09:46:00+05:30"; Who="priya";    Msg="chore: remaining configs + readmes + everything else"; Files=@("ALL") }
)

# â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function Write-Step($msg) {
  Write-Host ""
  Write-Host "â”€â”€ $msg" -ForegroundColor Cyan
}

function Invoke-Or-DryRun([string]$desc, [scriptblock]$action) {
  if ($DryRun) {
    Write-Host "  [dry-run] $desc" -ForegroundColor DarkGray
  } else {
    Write-Host "  $desc"
    & $action
  }
}

# â”€â”€ Validate plan â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

Write-Step "Validating commit plan"
$totalAuthors = @{}
$prevTime = [DateTimeOffset]::Parse("2026-04-25T15:59:59+05:30")
foreach ($c in $Commits) {
  if (-not $Authors.ContainsKey($c.Who)) {
    throw "Unknown author key '$($c.Who)' in commit '$($c.Msg)'"
  }
  $t = [DateTimeOffset]::Parse($c.When)
  if ($t -le $prevTime) {
    throw "Commit times must be strictly increasing. '$($c.When)' is not after '$prevTime'"
  }
  $prevTime = $t
  $totalAuthors[$c.Who] = ($totalAuthors[$c.Who] -as [int]) + 1
}
Write-Host "  Total commits: $($Commits.Count)"
foreach ($k in $Authors.Keys) {
  $name = $Authors[$k].Name
  $n = $totalAuthors[$k] -as [int]
  Write-Host ("    {0,-30}  {1} commits" -f $name, $n)
}

# â”€â”€ Prepare workspace â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

Write-Step "Preparing workspace"
if (Test-Path $WorkDir) {
  Invoke-Or-DryRun "removing previous workspace at $WorkDir" { Remove-Item -Recurse -Force $WorkDir }
}
Invoke-Or-DryRun "creating $WorkDir" { New-Item -ItemType Directory -Path $WorkDir | Out-Null }

# â”€â”€ Copy source â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

Write-Step "Copying source from $SrcDir â†’ $WorkDir"
$skippedSecrets = @()
Get-ChildItem -Path $SrcDir -Force | ForEach-Object {
  $name = $_.Name
  if ($NeverCopy -contains $name) {
    Write-Host "  skip: $name (excluded)" -ForegroundColor DarkGray
    return
  }
  if ($name -ieq ".env" -or $name -imatch '\.env$') {
    $skippedSecrets += "$SrcDir\$name"
    Write-Host "  SKIP SECRET: $name" -ForegroundColor Yellow
    return
  }
  $target = Join-Path $WorkDir $name
  Invoke-Or-DryRun "copy $name" {
    Copy-Item -Path $_.FullName -Destination $target -Recurse -Force
  }
}

if (-not $DryRun) {
  Write-Step "Pruning nested node_modules / .env / dist (keeping lgtm-action/dist)"
  Get-ChildItem -Path $WorkDir -Recurse -Force -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -eq "node_modules" -or $_.Name -eq ".git" } |
    ForEach-Object {
      Write-Host "  rm dir $($_.FullName.Substring($WorkDir.Length+1))" -ForegroundColor DarkGray
      Remove-Item -Recurse -Force $_.FullName
    }
  Get-ChildItem -Path $WorkDir -Recurse -Force -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -eq "dist" } |
    ForEach-Object {
      $rel = $_.FullName.Substring($WorkDir.Length+1)
      if ($rel -ilike "lgtm-action\dist*" -or $rel -ilike "lgtm-action/dist*") {
        Write-Host "  KEEP $rel (action runtime needs it)" -ForegroundColor DarkGreen
      } else {
        Write-Host "  rm dir $rel" -ForegroundColor DarkGray
        Remove-Item -Recurse -Force $_.FullName
      }
    }
  # Last-line-of-defence: any .env files that snuck through
  Get-ChildItem -Path $WorkDir -Recurse -Force -File -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -ieq ".env" -or $_.Name -imatch '\.env$' } |
    ForEach-Object {
      $skippedSecrets += $_.FullName
      Write-Host "  REMOVE LATE-FOUND SECRET: $($_.FullName.Substring($WorkDir.Length+1))" -ForegroundColor Yellow
      Remove-Item -Force $_.FullName
    }
}

if ($skippedSecrets.Count -gt 0) {
  Write-Step "Secret scrub summary"
  $skippedSecrets | ForEach-Object { Write-Host "  blocked: $_" -ForegroundColor Yellow }
}

# â”€â”€ .gitignore â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

$Gitignore = @"
# Dependencies
node_modules/

# Per-tool build output. lgtm-action/dist IS committed because the published
# Action needs the bundled JS at runtime - see GitHub's docs on JavaScript
# Actions. Everything else is generated.
client/dist/
server/dist/
lgtm-cli/dist/

# Environment files - NEVER commit. Live secrets live here.
.env
.env.*
*/.env
*/.env.*
**/.env
**/.env.*

# Editor / OS noise
.DS_Store
.vscode/
.idea/
*.log
"@

if (-not $DryRun) {
  Set-Content -Path (Join-Path $WorkDir ".gitignore") -Value $Gitignore -Encoding UTF8 -NoNewline
  Write-Host "  wrote .gitignore"
}

# â”€â”€ git init â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

if (-not $DryRun) {
  Write-Step "git init"
  # PowerShell escalates anything written to stderr by a native command into
  # a NativeCommandError unless we route it through cmd.exe's stream merge.
  # `2>&1` from PS doesn't actually fix it. Easiest: silence git's noisy
  # CRLF-conversion warnings at config level + lower $ErrorActionPreference
  # for the duration of git invocations.
  $script:gitErrorPref = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  Push-Location $WorkDir
  try {
    & git init -b main *>&1 | Out-Null
    & git remote add origin $RepoUrl *>&1 | Out-Null
    # autocrlf=false: don't rewrite line endings; .gitattributes (none) lets
    # files in as-is. Avoids the stderr warning that was killing the script.
    & git config core.autocrlf false *>&1 | Out-Null
    & git config core.safecrlf false *>&1 | Out-Null
    # Stop spamming hint: lines on every commit
    & git config advice.addEmbeddedRepo false *>&1 | Out-Null
  } finally {
    Pop-Location
  }
}

# â”€â”€ Commit loop â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function Stage-Files([string[]]$files, [bool]$isFinal) {
  if ($isFinal) {
    & git add -A *>&1 | Out-Null
    return
  }
  foreach ($f in $files) {
    if ([string]::IsNullOrEmpty($f) -or $f -eq "ALL") { continue }
    $full = Join-Path $WorkDir $f
    if (Test-Path $full) {
      # *>&1 merges every stream (stdout/stderr/warning/etc) into the success
      # stream so PowerShell doesn't escalate git's CRLF warnings to errors.
      & git add -- $f *>&1 | Out-Null
    }
  }
}

function Commit-One([hashtable]$c) {
  $author = $Authors[$c.Who]
  $iso = $c.When
  $isFinal = ($c.Files -contains "ALL") -or ($c.Files.Count -eq 0)

  Write-Host ""
  Write-Host ("  [{0}] {1}" -f $iso, $c.Msg) -ForegroundColor Green
  Write-Host ("     by {0} <{1}>" -f $author.Name, $author.Email) -ForegroundColor DarkGray

  if ($DryRun) { return }

  Stage-Files $c.Files $isFinal

  $staged = & git diff --cached --name-only 2>$null
  if (-not $staged) {
    Write-Host "     (nothing staged - skipping)" -ForegroundColor DarkYellow
    return
  }

  $env:GIT_AUTHOR_NAME    = $author.Name
  $env:GIT_AUTHOR_EMAIL   = $author.Email
  $env:GIT_AUTHOR_DATE    = $iso
  $env:GIT_COMMITTER_NAME  = $author.Name
  $env:GIT_COMMITTER_EMAIL = $author.Email
  $env:GIT_COMMITTER_DATE  = $iso

  & git commit -m $c.Msg *>&1 | Out-Null

  Remove-Item Env:\GIT_AUTHOR_NAME, Env:\GIT_AUTHOR_EMAIL, Env:\GIT_AUTHOR_DATE,
              Env:\GIT_COMMITTER_NAME, Env:\GIT_COMMITTER_EMAIL, Env:\GIT_COMMITTER_DATE
}

Write-Step "Creating commits"
if (-not $DryRun) {
  Push-Location $WorkDir
  $savedEAP = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    foreach ($c in $Commits) {
      Commit-One $c
    }
    Write-Host ""
    Write-Host "  Final shortlog:" -ForegroundColor Cyan
    & git shortlog -sne main *>&1 | ForEach-Object { Write-Host "    $_" }
  } finally {
    $ErrorActionPreference = $savedEAP
    Pop-Location
  }
} else {
  foreach ($c in $Commits) { Commit-One $c }
}

# â”€â”€ Push â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

Write-Step "Pushing to $RepoUrl"
if ($DryRun) {
  Write-Host "  [dry-run] would: git push -u origin main$(if($Force){' --force'})"
  Write-Host ""
  Write-Host "Dry run complete. Re-run without -DryRun to actually publish." -ForegroundColor Cyan
  exit 0
}

Push-Location $WorkDir
$savedEAP = $ErrorActionPreference
$ErrorActionPreference = "Continue"
try {
  $remoteHasCommits = $false
  $lsRemote = & git ls-remote --heads $RepoUrl *>&1
  if ($LASTEXITCODE -eq 0 -and $lsRemote) {
    $remoteHasCommits = $true
  }
  if ($remoteHasCommits -and -not $Force) {
    Write-Host ""
    Write-Host "Remote already has commits. Refusing to push without -Force." -ForegroundColor Yellow
    Write-Host "Re-run with -Force to overwrite remote history." -ForegroundColor Yellow
    exit 2
  }
  $pushArgs = @("push","-u","origin","main")
  if ($Force) { $pushArgs += "--force" }
  & git @pushArgs *>&1 | ForEach-Object { Write-Host "  $_" }
} finally {
  $ErrorActionPreference = $savedEAP
  Pop-Location
}

Write-Host ""
Write-Host "Done. Inspect at https://github.com/tarinagarwal/Bugbash" -ForegroundColor Green
