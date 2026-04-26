---
title: "BYOK: Why I Let Users Bring Their Own API Keys (And How I Built the Concurrency Pool)"
published: false
description: The economics and engineering behind building an AI product where users supply their own LLM keys instead of paying per-seat.
tags: ai, saas, startup, webdev
cover_image:
  [
    IMAGE: Diagram showing multiple users with different API keys (OpenAI,
    Gemini,
    Anthropic) all flowing into LGTM's per-key concurrency pool,
  ]
---

## The pricing problem nobody talks about

I built [LGTM](https://looksgoodtomeow.in) — an AI code review tool that runs 6 agents on every PR. Each review makes 7+ LLM calls (one per agent + synthesizer). At scale, that's a lot of tokens.

The math is brutal. Say you charge $20/month per user. A single PR review costs roughly $0.10-0.50 in LLM tokens depending on the model and diff size. A moderately active repo might get 100 PRs/month. That's $10-50 in API costs per repo — and you haven't even covered infrastructure yet.

Most AI dev tools solve this by charging $30-50/seat/month. That works for enterprise. It doesn't work for indie devs, open-source maintainers, or small teams.

## The BYOK model

LGTM takes a different approach: you bring your own API key.

- Got a Gemini key with free tier credits? Use that.
- Company gave you an OpenAI key with a fat rate limit? Plug it in.
- Prefer Anthropic's Claude? That works too.

The user controls their costs. I control the infrastructure. Everyone's happy.

But this creates an engineering challenge that most tutorials don't cover.

## The problem: per-key rate limiting

When you own the API key, you manage one global rate limit. Easy. When every user has their own key, you need per-key concurrency control.

Why? Because:

- User A's Gemini key has different rate limits than User B's OpenAI key
- Running 6 agents in parallel means 6 simultaneous LLM calls per review
- If two users trigger reviews at the same time, that's 12 concurrent calls — but split across different keys
- User A's burst shouldn't slow down User B

A global rate limiter would be wrong here. You need isolation.

## The per-key concurrency pool

Here's what I built. It's ~80 lines of TypeScript, no external dependencies:

```typescript
const MAX_CONCURRENT_PER_KEY = 6;
const SLOT_COOLDOWN_MS = 100;
const IDLE_CLEANUP_MS = 5 * 60 * 1000;

const pools = new Map<string, KeyPool>();

export async function withLLMSlot<T>(
  apiKey: string,
  fn: () => Promise<T>,
): Promise<T> {
  await acquireSlot(apiKey);
  try {
    return await fn();
  } finally {
    releaseSlot(apiKey);
  }
}
```

The API is dead simple — wrap any LLM call in `withLLMSlot(apiKey, () => ...)` and the pool handles the rest.

Under the hood:

- Each API key gets its own pool with 6 slots
- If all slots are busy, callers wait in a FIFO queue
- When a slot frees up, there's a 100ms cooldown before the next caller gets it (prevents burst-then-429 patterns)
- Idle pools auto-cleanup after 5 minutes to prevent memory leaks

The 100ms cooldown is the secret sauce. Without it, you release a slot and the next waiter immediately fires — which can trigger rate limits on providers that track requests-per-second. That tiny delay smooths out the burst.

## Why 6 concurrent slots?

LGTM runs 6 specialist agents in parallel. Each agent makes 1 LLM call (sometimes 2 with retries). So 6 slots means one full review can run without any agent waiting for a slot.

If a second review starts while the first is running, the second review's agents queue up behind the first. This is intentional — most LLM providers rate-limit at 5-10 concurrent requests per key. 6 is the sweet spot between throughput and not getting 429'd.

## The staggered launch trick

Even with 6 slots, firing all 6 agents at t=0 can spike the provider. So agents launch with a 150ms stagger:

```typescript
const agentPromises = activeAgents.map((agentType, i) =>
  new Promise((resolve) => setTimeout(resolve, i * 150)).then(() =>
    runAgent(agentType),
  ),
);
```

Agent 1 starts at 0ms, agent 2 at 150ms, agent 3 at 300ms... By the time agent 6 starts (750ms), agent 1 might already be done and freed its slot. Smooth.

## Security: keys are encrypted at rest

BYOK means you're storing user API keys. That's sensitive. LGTM encrypts all keys with AES-256 before storing in MongoDB. The API never returns full keys — only masked versions (`sk-proj-abc...xyz1`).

```
User enters key → encrypt(AES-256) → store in MongoDB
Review job starts → read from MongoDB → decrypt → use → discard
API response → mask key → return "sk-proj-abc...xyz1"
```

The encryption key lives in environment variables, never in the codebase.

## Would I do BYOK again?

100%. Here's why:

**Pros:**

- Zero LLM costs for me as the developer
- Users trust it more — their key, their data, their bill
- Supports multiple providers without me negotiating enterprise deals
- Free tier users can use Gemini's free API credits

**Cons:**

- More support questions ("why is my review failing?" → their key hit rate limits)
- Can't optimize prompts for one specific model — need to work across providers
- Users see the raw API costs, which can feel expensive even when it's cheaper than alternatives

The tradeoff is worth it, especially for a solo dev. I'd rather spend time building features than managing LLM billing infrastructure.

## Try it

[LGTM](https://looksgoodtomeow.in) is live. Bring your OpenAI, Gemini, or Anthropic key and get AI code reviews on your GitHub PRs in under 3 minutes.

```bash
# Or use the CLI
npm install -g @tarin/lgtm-cli
lgtm login
lgtm review
```

---

_Built by [Tarin Agarwal](https://github.com/tarinagarwal). If you've built a BYOK product, I'd love to hear how you handled rate limiting — drop a comment._
