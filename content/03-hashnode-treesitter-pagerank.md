---
title: "Building a Context-Aware Code Reviewer with Tree-Sitter and PageRank"
slug: context-aware-code-reviewer-tree-sitter-pagerank
tags: ai, tree-sitter, algorithms, code-review, github
cover_image:
  [
    IMAGE: Visualization of a dependency graph with nodes representing files and edges representing function calls,
    with PageRank scores highlighted on key nodes,
  ]
---

## The diff is not enough

Here's the dirty secret of AI code review tools: most of them just paste the diff into a prompt and ask "what's wrong?"

That's like asking a doctor to diagnose you by looking at one X-ray with no medical history. Sure, they might catch something obvious. But they'll miss the subtle stuff — the stuff that actually matters.

When someone modifies `auth.ts` in a PR, the reviewer needs to know:

- What calls `auth.ts`? (14 other files, turns out)
- What does `auth.ts` call? (the database layer, JWT library, session store)
- Is `auth.ts` a critical file or a utility? (critical — it's in the top 5 by PageRank)
- What patterns does this codebase follow? (middleware-based auth, not decorator-based)

I built this context layer for [LGTM](https://looksgoodtomeow.in), and it's the single biggest differentiator from tools that just read diffs.

## The indexing pipeline

When you connect a repo to LGTM, the context indexer runs three agents:

```
1. Code Indexer    → tree-sitter parsing → dependency graph → PageRank
2. Pattern Extractor → LLM analyzes top files → extracts conventions
3. History Summarizer → reads recent PRs → summarizes review patterns
```

Let's focus on agent #1 — the code indexer. It's the most interesting.

## Step 1: Parse everything with tree-sitter

Tree-sitter is a parser generator that builds concrete syntax trees. Unlike regex-based tools, it actually understands the grammar of each language. LGTM supports 12 languages:

JavaScript, TypeScript, TSX, Python, Go, Rust, Java, C, C++, C#, PHP, Ruby, and Kotlin.

For each file, tree-sitter extracts "tags" — definitions and references:

```
File: src/services/auth.ts
  DEFINITION: function validateToken (line 42)
  DEFINITION: function refreshSession (line 87)
  REFERENCE:  function hashPassword (from utils/crypto.ts)
  REFERENCE:  class UserModel (from models/user.ts)
```

This is done using `.scm` query files — S-expression patterns that match AST nodes. Here's a simplified example for JavaScript:

```scheme
;; Match function declarations
(function_declaration
  name: (identifier) @name) @definition.function

;; Match class declarations
(class_declaration
  name: (identifier) @name) @definition.class

;; Match call expressions (references)
(call_expression
  function: (identifier) @name) @reference.call
```

Each language has its own query file tuned to its AST structure.

## Step 2: Build the dependency graph

Once we have tags from every file, we build a directed graph:

- **Nodes** = files
- **Edges** = file A references a definition in file B

```typescript
function buildGraph(allTags: Tag[]): GraphData {
  // Group definitions by (name, kind)
  // For each reference, find matching definition
  // Create edge: referencing file → defining file
}
```

If `auth.ts` calls `hashPassword()` which is defined in `crypto.ts`, that's an edge from `auth.ts` → `crypto.ts`.

## Step 3: PageRank — find the important files

Not all files are equal. `index.ts` that re-exports everything is less important than `auth.ts` that handles all authentication logic. PageRank tells us which files are most "central" to the codebase.

The algorithm is the same one Google originally used for web pages, adapted for code:

```
PageRank intuition:
  A file is important if many other important files depend on it.
```

The implementation runs ~20 iterations with a damping factor of 0.85:

```typescript
function runPageRank(
  nodes: string[],
  edges: Map<string, string[]>,
  damping = 0.85,
  iterations = 20,
): Map<string, number> {
  const N = nodes.length;
  let ranks = new Map(nodes.map((n) => [n, 1 / N]));

  for (let i = 0; i < iterations; i++) {
    const newRanks = new Map<string, number>();
    for (const node of nodes) {
      let incomingRank = 0;
      // Sum rank contributions from all files that reference this file
      for (const [source, targets] of edges) {
        if (targets.includes(node)) {
          incomingRank += ranks.get(source)! / targets.length;
        }
      }
      newRanks.set(node, (1 - damping) / N + damping * incomingRank);
    }
    ranks = newRanks;
  }
  return ranks;
}
```

For most repos, this converges in under a second. The result is a ranked list of files by importance.

## Step 4: Generate the repo map

The top-ranked files get their signatures extracted into a "repo map" — a compressed representation of the codebase that fits in an LLM context window:

```
src/services/auth.ts (rank: 0.087)
  ├── function validateToken(token: string): Promise<User>
  ├── function refreshSession(sessionId: string): Promise<Session>
  └── function revokeAllSessions(userId: string): Promise<void>

src/models/user.ts (rank: 0.064)
  ├── class UserModel
  ├── method findByEmail(email: string): Promise<User>
  └── method updateLastLogin(userId: string): Promise<void>

src/middleware/auth.ts (rank: 0.052)
  └── function authMiddleware(req, res, next): void
```

This map gets included in every agent's prompt. So when the security agent reviews a change to `auth.ts`, it knows the full signature of every function, what calls it, and how important it is.

## The numbers

Some real stats from the indexer:

- **Batch processing**: 10 files at a time with 200ms delays (avoids GitHub API rate limits)
- **Max files**: 3,000 per repo (safety cap for monorepos)
- **Max file size**: 100KB (skips minified bundles and generated code)
- **Skip patterns**: 40+ patterns for node_modules, dist, lock files, images, etc.
- **Incremental updates**: On push events, only re-indexes changed files

## Does it actually help?

Yes. The difference between a diff-only review and a context-aware review is night and day.

**Diff-only review of a change to `auth.ts`:**

> "This function doesn't handle the case where token is null."

**Context-aware review of the same change:**

> "This function is called by 14 files including all API route handlers via `authMiddleware`. The null token case would bypass authentication for every protected endpoint. Critical severity."

Same finding, completely different impact assessment. The context turns a "nice to fix" into a "stop everything."

[IMAGE: Side-by-side comparison of a diff-only review vs. a context-aware LGTM review on the same PR, showing how context changes the severity assessment]

## Try it

[LGTM](https://looksgoodtomeow.in) is free to use with your own API key. Connect a repo and watch the indexer build context in real-time.

The indexer runs automatically on first connect and incrementally on every push. You can see the indexed file count, PageRank scores, and extracted patterns in the dashboard.

---

_Built by [Tarin Agarwal](https://github.com/tarinagarwal). If you're doing interesting things with tree-sitter, I want to hear about it._
