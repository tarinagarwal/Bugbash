import { Command } from "commander";
import { isLoggedIn } from "../lib/auth";
import api from "../lib/api";
import { error } from "../utils/output";
import chalk from "chalk";

export function registerWhoami(program: Command): void {
  program
    .command("whoami")
    .description("Show current logged-in user")
    .action(async () => {
      if (!isLoggedIn()) {
        error("Not logged in. Run: lgtm login");
        return;
      }

      let user: any;
      try {
        const res = await api.get("/auth/me");
        user = res.data.user ?? res.data;
      } catch {
        error(
          "Could not fetch user info. Check your connection or run: lgtm login",
        );
        return;
      }

      const provider = user.aiConfig?.defaultProvider || "not configured";
      const model = user.aiConfig?.defaultModel || "not configured";

      console.log(`\n  User:     ${chalk.bold(user.username)}`);
      console.log(
        `  Provider: ${provider === "not configured" ? chalk.yellow(provider) : chalk.green(provider)}`,
      );
      console.log(
        `  Model:    ${model === "not configured" ? chalk.yellow(model) : chalk.green(model)}`,
      );

      // Fetch billing status
      try {
        const billingRes = await api.get("/billing/status");
        const b = billingRes.data;
        const isPro = b.plan === "pro" && b.subscriptionStatus === "active";
        const planLabel = isPro ? chalk.green("Pro") : chalk.dim("Free");
        const usage = isPro
          ? chalk.dim(`${b.reviewsUsed} reviews this month`)
          : `${b.reviewsUsed}/${b.reviewLimit} reviews used`;
        console.log(`  Plan:     ${planLabel}`);
        console.log(`  Usage:    ${usage}`);
        if (!isPro && b.reviewsUsed >= b.reviewLimit) {
          console.log(
            chalk.yellow(
              `\n  Free limit reached. Upgrade: https://looksgoodtomeow.in/dashboard/pricing`,
            ),
          );
        }
      } catch {
        // billing endpoint might not be available, skip
      }

      console.log(
        `\n  Dashboard: ${chalk.dim("https://looksgoodtomeow.in/dashboard")}`,
      );
      console.log();
    });
}
