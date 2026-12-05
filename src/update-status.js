import fs from "node:fs/promises";
import { logger } from "./logger.js";

/**
 * Write an availability report. The report never describes available rewards as claimed.
 * @param {Array<{name:string,status:string,quantity:string}>} rewards
 */
export const updateStatus = async (rewards) => {
  const now = new Date();
  const date = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(now);

  const rows = rewards.map(({ name, status, quantity }) =>
    `| ${name.replaceAll("|", "\\|")} | ${status} | ${quantity.replaceAll("|", "\\|")} |`
  );

  const content = [
    "# 8 Ball Pool reward status",
    "",
    `Last checked: **${date} (Asia/Kolkata)**`,
    "",
    "> Read-only report from the official shop UI. “Available” means the shop displayed a claim option; it does not mean the reward was claimed.",
    "",
    "| Reward | Shop status | Quantity |",
    "|---|---|---|",
    ...rows,
    "",
    "This monitor does not click Claim or use undocumented/private endpoints.",
    "",
  ].join("\n");

  await fs.writeFile("REWARD_STATUS.md", content, "utf8");
  logger("success", "Reward status report written to REWARD_STATUS.md");
};
