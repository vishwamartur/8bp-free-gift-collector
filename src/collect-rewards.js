import puppeteer from "puppeteer";
import { logger } from "./logger.js";

/**
 * Read reward availability from the official shop using the player's Unique ID.
 * This module is deliberately read-only: it never clicks Claim or calls private APIs.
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

    const entryButton = await page.waitForSelector(loginSelector, {
      visible: true,
    });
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
    const continueButton = await page.waitForSelector(continueSelector, {
      visible: true,
    });
    await continueButton.click();

    await page.waitForNetworkIdle({ idleTime: 800, timeout: 20000 }).catch(() => {});
    await page.waitForSelector(".product-list-item", { visible: true, timeout: 30000 });

    const rewards = await page.$$eval(".product-list-item", (cards) =>
      cards.map((card) => {
        const button = card.querySelector("button");
        const buttonText = (button?.innerText || button?.textContent || "")
          .replace(/\s+/g, " ")
          .trim();
        const cardText = (card.innerText || "").replace(/\s+/g, " ").trim();
        const name = card.querySelector("h3")?.textContent?.trim() || "Unknown reward";
        const quantity = card.querySelector(".amount-text")?.textContent?.trim() || "";
        let status = "unknown";

        if (/\b(claimed|collected|owned)\b/i.test(buttonText + " " + cardText)) {
          status = "claimed";
        } else if (/\b(claim|free|get it|get now)\b/i.test(buttonText) || /^0(?:\.0+)?$/.test(buttonText)) {
          status = "available";
        } else if (button?.disabled || button?.getAttribute("aria-disabled") === "true") {
          status = "unavailable";
        }

        return { name, status, quantity };
      })
    );

    if (!rewards.length) {
      throw new Error("The official shop loaded but no reward cards were found.");
    }

    logger("success", `Read ${rewards.length} reward cards. No claim actions were performed.`);
    return rewards;
  } finally {
    await browser.close();
    logger("info", "Browser closed.");
  }
};
