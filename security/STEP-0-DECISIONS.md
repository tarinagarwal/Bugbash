# LGTM Security — Step 0: Scope Decisions

These are the decisions every later step depends on. Locked in vibe-code mode
on 2026-04-25 — flip any of them with a comment + commit, but don't change
silently.

---

## 1. Default policy (per-rule action mapping)

This is what every newly-enrolled repo gets out of the box. Customers can
override per-rule via the Policy Editor (step 5).

| Rule ID | Severity | Default action |
|---|---|---|
| `secrets.hardcoded` | critical | **block** |
| `workflow.privileged-container` | critical | **block** |
| `workflow.untrusted-input-shell-injection` | critical | **block** |
| `workflow.pull-request-target-with-head-checkout` | critical | **block** |
| `workflow.self-hosted-runner-on-public-repo` | high | **block** |
| `workflow.unpinned-action-checkout` | high | warn |
| `workflow.unpinned-third-party-action` | high | warn |
| `workflow.permissions-write-all` | high | warn |
| `workflow.missing-job-permissions` | medium | warn |
| `dockerfile.privileged-flag` | high | warn |
| `dockerfile.user-root-final` | high | warn |
| `dockerfile.add-from-url` | medium | warn |
| `deps.lockfile-hash-mismatch` | high | warn |
| `network.unallowlisted-outbound` | medium | warn |
| `workflow.trigger-weakening` | medium | warn |
| `workflow.external-reusable-workflow` | medium | warn |

**Rule of thumb for the matrix:**
- `block` = exploitable today + low false-positive rate. Halt the merge.
- `warn` = real risk, but legitimate uses exist. Show the finding, don't block.
- `off` = never the default. Customers turn rules off if they're noisy for
  their stack.

**Action semantics:**
- `block` — finding shows in PR review *and* fails the GitHub Check Run.
  Branch protection (if configured) prevents merge. Runtime Action (step 6,
  if installed) calls `core.setFailed`.
- `warn` — finding shows in PR review and Security tab. No Check Run failure.
  Doesn't influence runtime decisions.
- `off` — rule does not run. No finding emitted. Not stored in audit log.

---

## 2. Enrollment model

- **Per-repo, not per-org.** Org-level enrollment is a v2 ask. Keep
  `SecurityMonitor.repoId` as the FK from day one so adding `orgId` later is
  additive, not a migration.
- **Independent of `Repo.connected`.** A repo can be enrolled in Security
  without being connected for code review, and vice versa. The two surfaces
  share the `Repo` model but not enrollment state.
- **Cross-wire, one direction only:** when a repo is enrolled in Security AND
  connected for review, the existing PR-side `ci-security` agent (step 2)
  also writes its findings to the `SecurityAuditLog` with `source:
  "pr-review"`. Findings from the monitor (step 4) write `source: "monitor"`.
  The runtime Action (step 6) writes `source: "runtime"`. Same table, three
  ingest paths.

---

## 3. Plan tier gating

- **Free tier:** 1 enrolled repo. Cron rescans run weekly, not nightly.
  Audit log retention 90 days.
- **Pro tier (existing):** unlimited enrolled repos. Daily cron rescans.
  Indefinite audit log retention. Runtime Action tokens unlimited.
- **Enforcement point:** the `enroll` endpoint checks `User.plan` and the
  current count of `SecurityMonitor` docs for that user. Returns 402 with a
  `code: "plan_limit_reached"` body if exceeded — same shape the CLI already
  handles for review limits.
- **Existing free users do not get auto-enrolled.** Enrollment is always
  explicit. The free-tier cap protects us from accidental cost blowouts.

---

## 4. Audit log retention

- **Default:** indefinite. We never delete a `SecurityAuditLog` row
  automatically on Pro. Free tier deletes rows older than 90 days via a daily
  sweep job.
- **Per-repo override:** out of scope for v1. Add a `retentionDays?: number`
  field on `SecurityMonitor` so it's there when we need it, but don't expose
  in the UI yet.
- **Compliance posture:** the schema marks `_id`, `detectedAt`, `headSha`,
  `ruleId`, `severity`, `policyAction`, `file`, `line`, `codeSnippet` as
  immutable post-insert. Resolution fields (`resolvedAt`, `resolution`,
  `resolvedBy`) are mutable. Mongoose `pre("findOneAndUpdate")` and
  `pre("updateOne")` hooks reject any `$set` touching the immutable list.

---

## 5. Monorepo vs separate repo for `lgtm-action`

- **v1: monorepo.** New top-level dir `g:\New folder (5)\lgtm-action\`. One
  more `npm install` in CI, one more build target. Easier to keep the
  Action's API contract in lockstep with the server.
- **v1.1: spin out** to `tarin-lgtm/security-watchdog-action` repo when we
  publish to the GitHub Marketplace. Marketplace listings need a dedicated
  repo for the README + version tags. Migration is a `git filter-repo` once.

---

## 6. Things deliberately NOT decided in step 0

These are real questions but defer them rather than guess:

- **LLM choice for the phase-2 monitor scan.** Wait until step 4. Reuse
  whatever the user has configured in `User.aiProviders`; only fall back to a
  shared key if the user has none.
- **Slack/Discord notification destinations.** Step 7 ships with in-app +
  email only. Webhook destinations come when a customer asks for them.
- **Org-level dashboards / multi-repo posture rollups.** v2 once we have
  enough enrolled repos to make the rollup meaningful.
- **Auto-fix PRs** (we open a branch with `actions/checkout@<sha>` already
  pinned). Tempting but high blast radius — defer to v2 with explicit opt-in.

---

## Sign-off

Decisions above are the contract for steps 1-8. If a future step needs to
contradict one, update this doc in the same commit that makes the change so
the audit trail stays clean.

Locked: 2026-04-25
By: tarinagarwal
