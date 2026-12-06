import { collectRewards } from "./collect-rewards.js";
import { updateStatus } from "./update-status.js";
import { logger } from "./logger.js";

const userUniqueID = process.env.EIGHT_BALL_POOL_UNIQUE_ID?.trim();

if (!userUniqueID) {
  throw new Error("Missing EIGHT_BALL_POOL_UNIQUE_ID. Add it as a GitHub Actions repository secret.");
}

const rewards = await collectRewards(userUniqueID);
await updateStatus(rewards);
logger("success", "Daily Reward claim attempt and reward status report completed. Check REWARD_STATUS.md for confirmed status.");
