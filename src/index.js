import fs from "node:fs/promises";
import { collectRewards } from "./collect-rewards.js";
import { updateStatus } from "./update-status.js";
import { logger } from "./logger.js";

const userUniqueID = process.env["8BP_UNIQUE_ID"]?.trim();

if (!userUniqueID) {
  throw new Error("Missing 8BP_UNIQUE_ID. Add it as a GitHub Actions repository secret.");
}

const rewards = await collectRewards(userUniqueID);
await updateStatus(rewards);
logger("success", "Reward availability report updated. No rewards were automatically claimed.");
