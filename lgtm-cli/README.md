# @tarin/lgtm-cli

AI-powered code review from your terminal. **Looks Good To Meow** runs multiple specialized agents (security, bugs, performance, readability, best practices) against your code and delivers a synthesized verdict — before you even push.

## Install

```bash
npm install -g @tarin/lgtm-cli
```

## Quick Start

```bash
# Authenticate with GitHub
lgtm login

# Set your AI provider key
lgtm config set-key --provider openai --key sk-...

# Review your local changes
lgtm review

# Review only staged changes
lgtm review --staged

# Review a specific PR
lgtm review --pr 42
```

## Commands

| Command                | Description                              |
| ---------------------- | ---------------------------------------- |
| `lgtm login`           | Authenticate via GitHub OAuth            |
| `lgtm logout`          | Clear stored credentials                 |
| `lgtm whoami`          | Show current user                        |
| `lgtm config set-key`  | Configure AI provider (OpenAI or Gemini) |
| `lgtm config show`     | Show current configuration               |
| `lgtm repo connect`    | Connect current repo to LGTM             |
| `lgtm repo index`      | Index repo for context-aware reviews     |
| `lgtm repo status`     | Check repo connection and index status   |
| `lgtm review`          | Review local uncommitted changes         |
| `lgtm review --staged` | Review staged changes only               |
| `lgtm review --pr <n>` | Trigger review for a specific PR         |
| `lgtm help`            | Show help and available commands         |

## How It Works

1. Your diff is sent to the LGTM server
2. Five specialized AI agents analyze your code in parallel
3. A synthesizer agent combines findings into a final verdict
4. Results stream back to your terminal in real-time

## Supported Providers

- **OpenAI** — GPT-4o, GPT-4o-mini, o3-mini, and more
- **Google Gemini** — Gemini 2.0 Flash, Gemini 2.5 Pro, and more

## Requirements

- Node.js 18+
- A GitHub account
- An API key from OpenAI or Google Gemini

## Links

- Website: [looksgoodtomeow.in](https://looksgoodtomeow.in)
- Docs: [looksgoodtomeow.in/docs](https://looksgoodtomeow.in/docs)
