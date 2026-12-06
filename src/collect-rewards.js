import puppeteer from "puppeteer";
import { logger } from "./logger.js";

/**
 * Submit the player's ID through BlackBird's publicly visible reward form.
 * This intentionally uses the page UI only: no private API calls, login, or password.
 */
export const collectRewards = async (userUniqueID) => {
  if (!/^\\d{6,15}$/.test(userUniqueID)) {
    throw new Error("EIGHT_BALL_POOL_UNIQUE_ID must contain 6–15 digits.");
  }

  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(30000);
    await page.setUserAgent(
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    );
    await page.setExtraHTTPHeaders({ "Accept-Language": "en-US,en;q=0.9" });

    logger("info", "Opening BlackBird's public ID-only reward claim page.");
    await page.goto(
      "https://www.bbirdg.com/blogs/8-ball-pool-rewards/claim-free-daily-rewards",
      { waitUntil: "domcontentloaded", timeout: 45000 }
    );
    await page.waitForFunction(
      () => [...document.querySelectorAll("input")].some((el) =>
        el.offsetParent !== null &&
        (el.placeholder || "").includes("1234567890")
      ),
      { timeout: 30000 }
    );

    const idHandle = await page.evaluateHandle(() =>
      [...document.querySelectorAll("input")].find((el) =>
        el.offsetParent !== null &&
        (el.placeholder || "").includes("1234567890")
      ) || null
    );
    const idInput = idHandle.asElement();
    if (!idInput) throw new Error("BlackBird's visible Unique ID field was not found.");

    await idInput.click();
    await idInput.type(userUniqueID, { delay: 25 });

    const buttonHandle = await page.evaluateHandle(() =>
      [...document.querySelectorAll("button, input[type=submit]")].find((el) => {
        if (el.offsetParent === null) return false;
        const label = (el.innerText || el.value || el.textContent || "")
          .replace(/\\s+/g, " ").trim().toLowerCase();
        return label.includes("claim rewards");
      }) || null
    );
    const claimButton = buttonHandle.asElement();
    if (!claimButton) throw new Error("BlackBird's visible Claim Rewards button was not found.");

    logger("info", "Submitting the Unique ID once through BlackBird's visible form.");
    await claimButton.click();

    await page.waitForFunction(() => {
      const text = (document.body?.innerText || "").toLowerCase();
      return /successfully claimed|rewards claimed|claim successful|successfully delivered|rewards delivered|already claimed|invalid unique id|invalid player id|unable to claim|claim failed|something went wrong/.test(text);
    }, { timeout: 60000 }).catch(() => null);

    const result = await page.evaluate(() => {
      const text = (document.body?.innerText || "").replace(/\\s+/g, " ").trim();
      const lower = text.toLowerCase();
      if (/successfully claimed|rewards claimed|claim successful|successfully delivered|rewards delivered/.test(lower)) {
        return { status: "success", message: "BlackBird displayed a reward-claim success message." };
      }
      if (/already claimed/.test(lower)) {
        return { status: "already_claimed", message: "BlackBird reported that the reward was already claimed." };
      }
      if (/invalid unique id|invalid player id|unable to claim|claim failed|something went wrong/.test(lower)) {
        return { status: "failed", message: "BlackBird displayed a claim error. Check the page manually." };
      }
      return { status: "unverified", message: "The page did not display a recognizable final claim result. Check BlackBird manually; the workflow will not report success." };
    });

    if (result.status === "failed" || result.status === "unverified") {
      throw new Error(result.message);
    }
    logger("success", result.message);
    return result;
  } finally {
    await browser.close();
    logger("info", "Browser closed.");
  }
};
