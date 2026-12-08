import fs from "node:fs/promises";
import { collectRewards } from "./collect-rewards.js";
import { logger } from "./logger.js";

const userUniqueID = process.env.EIGHT_BALL_POOL_UNIQUE_ID?.trim();

const date = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Asia/Kolkata"
}).format(new Date());

let result;
if (!userUniqueID) {
  result = {
    status: "failed",
    message: "Missing EIGHT_BALL_POOL_UNIQUE_ID. Add it as a GitHub Actions repository secret; the player ID is intentionally not stored in source code."
  };
} else {
  try {
    result = await collectRewards(userUniqueID);
  } catch (error) {
    result = {
      status: "failed",
      message: error?.message || "Unexpected automation error. See the diagnostic artifact."
    };
  }
}

const report = [
  "# 8 Ball Pool reward claim status",
  "",
  `Last attempt: **${date} (Asia/Kolkata)**`,
  "",
  `Status: **${result.status}**`,
  "",
  result.message,
  "",
  "> A success status is written only when a recognizable response appears in a visible response element or dialog. Verify the reward in-game as well.",
  ""
].join("\\n");

await fs.writeFile("CLAIM_STATUS.md", report, "utf8");
logger(result.status === "success" || result.status === "already_claimed" ? "success" : "error", "CLAIM_STATUS.md updated.");

if (result.status === "failed" || result.status === "unverified") {
  process.exitCode = 1;
}
