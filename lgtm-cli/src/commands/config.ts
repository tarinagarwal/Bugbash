import { Command } from "commander";
import { isLoggedIn } from "../lib/auth";
import api from "../lib/api";
import { success, error, info } from "../utils/output";
import { confirm, select } from "../utils/prompt";
import chalk from "chalk";

async function setKey(opts: { provider: string; key: string }) {
  if (!isLoggedIn()) {
    error("Not logged in. Run: lgtm login");
    return;
  }
  if (!opts.provider || !opts.key) {
    error(
      "--provider and --key are required.\n  Example: lgtm config set-key --provider openai --key sk-...",
    );
    return;
  }
  const validProviders = ["openai", "gemini"];
  if (!validProviders.includes(opts.provider.toLowerCase())) {
    error(
      `Invalid provider "${opts.provider}". Supported: ${validProviders.join(", ")}`,
    );
    return;
  }

  console.log("Validating API key...");
  try {
    const validateRes = await api.post("/ai/providers/validate", {
      provider: opts.provider,
      apiKey: opts.key,
    });
    if (validateRes.data.valid === false) {
      error(
        `Invalid API key. ${validateRes.data.error || "Please check and try again."}`,
      );
      return;
    }
  } catch {
    error("Invalid API key. Please check and try again.");
    return;
  }

  try {
    await api.post("/ai/providers", {
      provider: opts.provider,
      apiKey: opts.key,
    });
  } catch (err: any) {
    error(`Failed to save key: ${err.response?.data?.error || err.message}`);
    return;
  }
  success(`${capitalize(opts.provider)} key validated and saved`);
  info(
    "Next: Set a default model with: lgtm config set-model --provider " +
      opts.provider,
  );
}

async function setModel(opts: { provider: string; model?: string }) {
  if (!isLoggedIn()) {
    error("Not logged in. Run: lgtm login");
    return;
  }
  if (!opts.provider) {
    error("--provider is required");
    return;
  }

  let model = opts.model;

  if (!model) {
    const res = await api.get("/ai/providers");
    const data = res.data;
    const availableModels: Record<string, string[]> =
      data.availableModels || {};
    const models: string[] = availableModels[opts.provider] || [];

    if (!models.length) {
      error(
        `No models available for ${opts.provider}. Set a key first: lgtm config set-key --provider ${opts.provider} --key YOUR_KEY`,
      );
      return;
    }

    model = await select(
      "Select a model:",
      models.map((m) => ({ name: m, value: m })),
    );
  }

  try {
    await api.patch("/ai/default", { provider: opts.provider, model });
  } catch (err: any) {
    error(`Failed to set model: ${err.response?.data?.error || err.message}`);
    return;
  }
  success(`Default model set to ${model} (${opts.provider})`);
}

async function showConfig() {
  if (!isLoggedIn()) {
    error("Not logged in. Run: lgtm login");
    return;
  }

  let user: any, data: any;
  try {
    const [meRes, providersRes] = await Promise.all([
      api.get("/auth/me"),
      api.get("/ai/providers"),
    ]);
    user = meRes.data.user ?? meRes.data;
    data = providersRes.data;
  } catch (err: any) {
    error(
      `Could not fetch config: ${err.response?.data?.error || err.message}`,
    );
    return;
  }
  const providers: any[] = data.providers ?? data;
  const defaultProvider =
    data.defaultProvider ?? user.aiConfig?.defaultProvider;
  const defaultModel = data.defaultModel ?? user.aiConfig?.defaultModel;

  console.log(`\nLogged in as:   ${chalk.bold(user.username)}`);
  console.log("Providers:");

  for (const p of providers) {
    const isDefault = p.provider === defaultProvider;
    const keyDisplay = p.maskedKey
      ? chalk.green(p.maskedKey)
      : chalk.dim("not configured");
    const modelDisplay = isDefault ? defaultModel || "not set" : "not set";
    const tag = isDefault ? chalk.cyan(" [DEFAULT]") : "";
    console.log(
      `  ${p.provider.padEnd(12)} ${keyDisplay.padEnd(20)} model: ${modelDisplay}${tag}`,
    );
  }
  console.log();
}

async function removeKey(opts: { provider: string }) {
  if (!isLoggedIn()) {
    error("Not logged in. Run: lgtm login");
    return;
  }
  if (!opts.provider) {
    error("--provider is required");
    return;
  }

  const ok = await confirm(`Remove ${capitalize(opts.provider)} API key?`);
  if (!ok) return;

  try {
    await api.delete(`/ai/providers/${opts.provider}`);
  } catch (err: any) {
    error(`Failed to remove key: ${err.response?.data?.error || err.message}`);
    return;
  }
  success(`${capitalize(opts.provider)} key removed`);
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function registerConfig(program: Command): void {
  const config = program
    .command("config")
    .description("Manage AI provider configuration");

  config
    .command("set-key")
    .description("Add or update an AI provider API key")
    .requiredOption("--provider <name>", "Provider name (openai, gemini)")
    .requiredOption("--key <apikey>", "API key")
    .action(setKey);

  config
    .command("set-model")
    .description("Set the default AI model")
    .requiredOption("--provider <name>", "Provider name")
    .option("--model <model>", "Model name (omit for interactive selection)")
    .action(setModel);

  config
    .command("show")
    .description("Show current configuration")
    .action(showConfig);

  config
    .command("remove-key")
    .description("Remove an AI provider API key")
    .requiredOption("--provider <name>", "Provider name")
    .action(removeKey);
}
