import puppeteer from "puppeteer";
import { logger } from "./logger.js";

/**
 * Read-only monitor for the official 8 Ball Pool shop.
 * It never clicks Claim or attempts to bypass the shop's login requirement.
 */
export const collectRewards = async (userUniqueID) => {
  if (!/^\d{6,15}$/.test(userUniqueID)) {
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

    logger("info", "Opening the official 8 Ball Pool shop.");
    await page.goto("https://8ballpool.com/en/shop", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });

    const entrySelector =
      'xpath///button[contains(normalize-space(.), "Login") or contains(normalize-space(.), "Log in") or contains(normalize-space(.), "Sign in") or contains(normalize-space(.), "Get started")]';
    const entry = await page.waitForSelector(entrySelector, { visible: true });
    await entry.click();

    const idInput = await page.waitForSelector('input[type="text"], input:not([type])', {
      visible: true,
    });
    await idInput.type(userUniqueID, { delay: 25 });

    const goSelector =
      'xpath///button[contains(normalize-space(.), "Go") or contains(normalize-space(.), "Submit") or contains(normalize-space(.), "Continue")]';
    const go = await page.waitForSelector(goSelector, { visible: true });
    await go.click();

    await page.waitForNetworkIdle({ idleTime: 800, timeout: 20000 }).catch(() => {});
    await page.waitForSelector(".product-list-item", { visible: true, timeout: 30000 });

    const rewards = await page.$$eval(".product-list-item", (cards) =>
      cards.map((card) => {
        const button = card.querySelector("button");
        const buttonText = (button?.innerText || button?.textContent || "")
          .replace(/\s+/g, " ").trim();
        const cardText = (card.innerText || "").replace(/\s+/g, " ").trim();
        const name = card.querySelector("h3")?.textContent?.trim() || "Unknown reward";
        const quantity = card.querySelector(".amount-text")?.textContent?.trim() || "";
        let status = "unknown";

        if (/\b(claimed|collected|owned)\b/i.test(buttonText + " " + cardText)) {
          status = "claimed";
        } else if (/^claim$/i.test(buttonText)) {
          status = "available_manual_claim";
        } else if (button?.disabled || button?.getAttribute("aria-disabled") === "true") {
          status = "unavailable";
        }
        return { name, status, quantity };
      })
    );

    if (!rewards.length) {
      throw new Error("The shop loaded but no reward cards were found.");
    }

    const bodyText = await page.evaluate(() => document.body.innerText || "");
    if (/Please login to continue with the purchase/i.test(bodyText)) {
      logger("warn", "The shop requires an authenticated session to complete a claim. No claim was attempted.");
    }
    logger("success", `Read ${rewards.length} reward cards. This run was read-only.`);
    return rewards;
  } finally {
    await browser.close();
    logger("info", "Browser closed.");
  }
};
