---
title: I Built an AI Code Reviewer with 6 Parallel Agents — Here's the Architecture
published: false
description: How I designed a multi-agent system that reviews PRs in under 3 minutes using tree-sitter, BullMQ, and a synthesizer that actually makes decisions.
tags: ai, architecture, github, opensource
cover_image:
  [
    IMAGE: Screenshot of LGTM dashboard showing the agent pipeline mid-review — all 6 agents + synthesizer with progress indicators,
  ]
---

## The problem that started it all

I was maintaining a repo during Social Winter of Code. Hundreds of PRs flooding in. I tried CodeRabbit — solid tool, but the pricing didn't make sense for an open-source maintainer reviewing 40+ PRs a week on a student budget.

So I thought: what if I just build my own?

That "what if" turned into LGTM (Looks Good To Meow) — an AI-powered code review platform that runs 6 specialist agents in parallel on every PR, then synthesizes their findings into a single GitHub review.

Here's how the whole thing works under the hood.

## The big picture

```
GitHub Webhook (PR opened/updated)
        ↓
   Express API → enqueues job → Redis (BullMQ)
        ↓
   Review Worker picks up job
        ↓
   ┌─────────────────────────────────────┐
   │  1. Fetch PR diff from GitHub API   │
   │  2. Parse diff (custom parser)      │
   │  3. Build context (tree-sitter)     │
   │  4. Run 6 agents IN PARALLEL        │
   │  5. Synthesizer weighs all findings │
   │  6. Post GitHub PR review           │
   │  7. Save to MongoDB                 │
   └─────────────────────────────────────┘
```

The whole pipeline runs in under 3 minutes for most PRs. Let me break down each piece.

## The 6 specialist agents

Instead of one giant prompt that tries to do everything, I split the review into 6 focused agents. Each one is an expert in its domain:

| Agent              | What it looks for                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Security**       | SQL injection, XSS, hardcoded secrets, auth bypasses. Also runs a regex-based pre-scanner for leaked API keys before even hitting the LLM. |
| **Bugs**           | Logic errors, null pointer risks, race conditions, off-by-one errors.                                                                      |
| **Performance**    | N+1 queries, unnecessary re-renders, missing indexes, memory leaks.                                                                        |
| **Readability**    | Naming conventions, function length, dead code, confusing control flow.                                                                    |
| **Best Practices** | Design patterns, error handling, testing gaps, dependency issues.                                                                          |
| **Documentation**  | Missing JSDoc, outdated comments, README gaps, changelog entries.                                                                          |

All 6 run in parallel with a 90-second timeout each. If one agent fails or times out, the others still complete — you get a partial review instead of nothing.

```typescript
// Staggered launch to avoid slamming the LLM API
const STAGGER_MS = 150;

const agentPromises = activeAgents.map((agentType, i) =>
  new Promise((resolve) => setTimeout(resolve, i * STAGGER_MS)).then(() =>
    withTimeout(
      AGENT_RUNNERS[agentType](agentInput),
      AGENT_TIMEOUT_MS,
      agentType,
    ),
  ),
);

const results = await Promise.allSettled(agentPromises);
```

That 150ms stagger is subtle but important — it prevents all 6 agents from hitting the LLM provider at the exact same millisecond, which can trigger rate limits.

## The synthesizer (agent #7)

This is the brain. After all 6 agents finish, the synthesizer:

1. Aggregates all findings across agents
2. Counts severities (critical, high, medium, low, info)
3. Runs a heuristic verdict first (any critical = request changes, 3+ high = request changes)
4. Asks the LLM to confirm or override the heuristic with full context
5. Generates inline comments, a confidence score, and a changelog entry

```typescript
// Heuristic pre-check before LLM call
let heuristicVerdict = "approve";
if (severityCounts.critical > 0) {
  heuristicVerdict = "request_changes";
} else if (severityCounts.high >= 3) {
  heuristicVerdict = "request_changes";
} else if (severityCounts.high > 0 || severityCounts.medium >= 5) {
  heuristicVerdict = "comment";
}
```

The LLM can override this — maybe those "high" findings are actually debatable style preferences. But the heuristic ensures we never approve a PR with a SQL injection just because the LLM hallucinated.

[IMAGE: Screenshot of a completed LGTM review on GitHub showing the verdict, confidence score, and inline comments]

## Context is everything — tree-sitter + PageRank

Most AI code review tools just look at the diff. That's like reviewing a book by reading one page.

LGTM builds a full understanding of your codebase using tree-sitter parsing. It supports 12 languages:

- JavaScript, TypeScript, TSX, Python, Go, Rust, Java
- C, C++, C#, PHP, Ruby, Kotlin

The indexer parses every file, extracts function/class definitions and their relationships, then runs PageRank to figure out which files are most important in the codebase. When reviewing a PR, the agents get context about _what the changed code connects to_ — not just the diff itself.

```
Indexer Pipeline:
  1. Fetch repo tree from GitHub API
  2. Parse each file with tree-sitter → extract tags (definitions, references)
  3. Build a dependency graph (file A calls function in file B → edge)
  4. Run PageRank (~20 iterations) → rank files by importance
  5. Generate a repo map (top-ranked files with their signatures)
```

This means when someone modifies `auth.ts`, the agents know it's called by 14 other files and handles JWT validation — they don't just see the raw diff.

## The job queue — BullMQ + Redis

Reviews are CPU-heavy and involve multiple LLM calls. You can't do this in a request handler. BullMQ handles the orchestration:

```typescript
const worker = new Worker("review", processReviewJob, {
  connection: redisConnection,
  concurrency: 3, // 3 reviews at once
  limiter: {
    max: 10,
    duration: 60000, // max 10 per minute
  },
  stalledInterval: 60000,
  maxStalledCount: 2,
});
```

Key design decisions:

- **3 retries with exponential backoff** — LLM APIs are flaky, this handles transient failures
- **Stalled job detection** — if a worker crashes mid-review, BullMQ picks it up
- **Orphan cleanup on startup** — any PRs stuck at "reviewing" get reset to "pending" when the server restarts

## BYOK — Bring Your Own Key

This was a deliberate architecture choice. Instead of me paying for everyone's LLM calls (and going broke), users bring their own API keys for OpenAI, Google Gemini, or Anthropic.

The tricky part: each user's key has its own rate limits. User A's Gemini key shouldn't block User B's OpenAI calls. So I built a per-key concurrency pool:

```typescript
const MAX_CONCURRENT_PER_KEY = 6;

export async function withLLMSlot<T>(
  apiKey: string,
  fn: () => Promise<T>,
): Promise<T> {
  await acquireSlot(apiKey); // waits in FIFO queue if all 6 slots busy
  try {
    return await fn();
  } finally {
    releaseSlot(apiKey); // 100ms cooldown before next caller gets the slot
  }
}
```

6 concurrent calls per key, FIFO queue for overflow, 100ms cooldown between releases, auto-cleanup of idle pools after 5 minutes. Simple but effective.

## What I'd do differently

- **Start with fewer agents.** 6 was ambitious. 3 (security, bugs, performance) would've shipped faster and covered 80% of the value.
- **Skip PageRank initially.** It's cool but the simpler "just include the full files that changed" approach works for most repos under 500 files.
- **Build the CLI earlier.** Turns out devs love reviewing local changes before even pushing. The CLI became one of the most-used features.

## Try it out

LGTM is live at [looksgoodtomeow.in](https://looksgoodtomeow.in). Connect your GitHub repos, add your API key, and get your first review in under 3 minutes.

There's also a CLI if you prefer the terminal:

```bash
npm install -g @tarin/lgtm-cli
lgtm login
lgtm review          # review uncommitted changes
lgtm review --pr 42  # trigger a PR review
```

If you found this interesting, I'd love to hear what you think. Drop a comment or find me on GitHub.

---

_Built solo by [Tarin Agarwal](https://github.com/tarinagarwal). If you're drowning in PRs, give it a shot._
