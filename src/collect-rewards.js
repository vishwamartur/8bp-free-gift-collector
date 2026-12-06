import puppeteer from "puppeteer";
import { logger } from "./logger.js";

/**
 * Claim only the visible, free Daily Reward through the official shop UI.
 * No private endpoints, API replay, payment actions, or account credentials are used.
 * @param {string} userUniqueID
 * @returns {Promise<Array<{name:string,status:string,quantity:string}>>}
 */
export const collectRewards = async (userUniqueID) => {
  if (!/^\d{6,15}$/.test(userUniqueID)) {
    throw new Error("8BP_UNIQUE_ID must contain 6–15 digits.");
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

    logger("info", "Opening the official 8 Ball Pool shop.");
    await page.goto("https://8ballpool.com/en/shop", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });

    const loginSelector =
      'xpath///button[contains(normalize-space(.), "Login") or contains(normalize-space(.), "Log in") or contains(normalize-space(.), "Sign in") or contains(normalize-space(.), "Get started")]';
    const entryButton = await page.waitForSelector(loginSelector, { visible: true });
    await entryButton.click();

    let idInput;
    try {
      idInput = await page.waitForSelector('input[type="text"], input:not([type])', {
        visible: true,
      });
    } catch {
      throw new Error("The official shop did not show its Unique ID field.");
    }
    await idInput.type(userUniqueID, { delay: 35 });

    const continueSelector =
      'xpath///button[contains(normalize-space(.), "Go") or contains(normalize-space(.), "Submit") or contains(normalize-space(.), "Continue") or contains(normalize-space(.), "Login") or contains(normalize-space(.), "Log in") or contains(normalize-space(.), "Sign in") or contains(normalize-space(.), "Get started")]';
    const continueButton = await page.waitForSelector(continueSelector, { visible: true });
    await continueButton.click();

    await page.waitForNetworkIdle({ idleTime: 800, timeout: 20000 }).catch(() => {});
    await page.waitForSelector(".product-list-item", { visible: true, timeout: 30000 });

    // Restrict the action to the Daily Reward card and its exact visible "Claim" button.
    const cards = await page.$$(".product-list-item");
    let dailyRewardClaimed = false;
    for (const card of cards) {
      const name = await card.$eval("h3", (el) => el.textContent?.trim() || "").catch(() => "");
      if (!/^Daily Reward\b/i.test(name)) continue;

      const button = await card.$("button");
      if (!button) continue;
      const buttonText = await button.evaluate((el) => (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim());
      if (buttonText !== "Claim") {
        logger("info", `Daily Reward not claimable (button: "${buttonText || "not found"}").`);
        break;
      }

      logger("info", "Daily Reward is available; clicking its visible Claim button.");
      await button.click();

      // Confirm success by either a recognized success state or the card becoming claimed.
      // A toast can be absent or its text can differ, so the card state is the primary signal.
      try {
        await page.waitForFunction(
          (targetCard) => {
            const claimButton = targetCard.querySelector("button");
            const text = (claimButton?.innerText || claimButton?.textContent || "")
              .replace(/\s+/g, " ")
              .trim();
            const cardText = (targetCard.innerText || "")
              .replace(/\s+/g, " ")
              .trim();
            const toastText = document.body.innerText || "";

            const claimedButton = /^Claimed$/i.test(text);
            const successToast = /Successful claim\.?/i.test(toastText);
            const claimedCard = /\b(Claimed|Collected)\b/i.test(cardText);

            return claimedButton || (successToast && claimedCard);
          },
          { timeout: 30000 },
          card
        );
        dailyRewardClaimed = true;
        logger("success", 'Daily Reward confirmed by the updated card or success toast.');
      } catch (error) {
        const diagnostic = await page.evaluate(() => ({
          bodyText: (document.body.innerText || "").replace(/\s+/g, " ").trim().slice(-1500),
          cardText: cardTextForDiagnostic(),
        }));

        function cardTextForDiagnostic() {
          return "";
        }

        logger("error", `Claim confirmation timed out. Page: ${diagnostic.bodyText.slice(-500)}`);
        throw error;
      }
      break;
    }

    const rewards = await page.$$eval(".product-list-item", (items) =>
      items.map((card) => {
        const button = card.querySelector("button");
        const buttonText = (button?.innerText || button?.textContent || "").replace(/\s+/g, " ").trim();
        const cardText = (card.innerText || "").replace(/\s+/g, " ").trim();
        const name = card.querySelector("h3")?.textContent?.trim() || "Unknown reward";
        const quantity = card.querySelector(".amount-text")?.textContent?.trim() || "";
        let status = "unknown";

        if (/\b(claimed|collected|owned)\b/i.test(buttonText + " " + cardText)) {
          status = "claimed";
        } else if (/^Claim$/i.test(buttonText)) {
          status = "available";
        } else if (button?.disabled || button?.getAttribute("aria-disabled") === "true") {
          status = "unavailable";
        }
        return { name, status, quantity };
      })
    );

    if (!rewards.length) throw new Error("The official shop loaded but no reward cards were found.");
    logger("success", `Read ${rewards.length} reward cards. Daily Reward claim confirmed: ${dailyRewardClaimed}.`);
    return rewards;
  } finally {
    await browser.close();
    logger("info", "Browser closed.");
  }
};
