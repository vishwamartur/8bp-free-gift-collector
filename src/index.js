import fs from "node:fs/promises";
import { collectRewards } from "./collect-rewards.js";
import { logger } from "./logger.js";

const userUniqueID = process.env.EIGHT_BALL_POOL_UNIQUE_ID?.trim();
if (!userUniqueID) {
  throw new Error("Missing EIGHT_BALL_POOL_UNIQUE_ID. Add it as a GitHub Actions repository secret.");
}

const result = await collectRewards(userUniqueID);
const date = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
}).format(new Date());

const report = [
  "# 8 Ball Pool reward claim status",
  "",
  `Last attempt: **${date} (Asia/Kolkata)**`,
  "",
  `Status: **${result.status}**`,
  "",
  result.message,
  "",
  "> A success status is written only when BlackBird's page displays a recognizable success message. Verify the reward in-game as well.",
  "",
].join("\n");

await fs.writeFile("CLAIM_STATUS.md", report, "utf8");
logger("success", "CLAIM_STATUS.md updated.");
