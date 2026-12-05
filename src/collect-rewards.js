import puppeteer from "puppeteer";

import { logger } from "./logger.js";
import { makeRewardData } from "./utils.js";

/**
 * Collect rewards that are visibly available to claim.
 * A click is not treated as a successful claim until the shop UI changes.
 *
 * @param {string} userUniqueID
 * @returns {Promise<string[]>}
 */
export const collectRewards = async (userUniqueID) => {
  const pageUrl = "https://8ballpool.com/en/shop";
  const delay = 100;
  const BROWSER_ARGS = ["--no-sandbox", "--disable-setuid-sandbox"];
  const TIMEOUT = 30000;
  const CLAIM_VERIFY_TIMEOUT = 10000;

  logger("debug", "🚀 Launching browser...");
  const browser = await puppeteer.launch({
    headless: true,
    slowMo: delay,
    args: BROWSER_ARGS,
  });

  try {
    const page = await browser.newPage();
    await page.setUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    );
    await page.setExtraHTTPHeaders({ "Accept-Language": "en-US,en;q=0.9" });

    logger("info", `🌐 Navigating to ${pageUrl}`);
    await page.goto(pageUrl, { waitUntil: "domcontentloaded", timeout: TIMEOUT });
    await new Promise((resolve) => setTimeout(resolve, 2000));

    const LOGIN_SELECTOR =
      'xpath///button[contains(normalize-space(.), "Login") or contains(normalize-space(.), "Log in") or contains(normalize-space(.), "Sign in") or contains(normalize-space(.), "Get started")]';

    let loginButton;
    try {
      loginButton = await page.waitForSelector(LOGIN_SELECTOR, {
        visible: true,
        timeout: TIMEOUT,
      });
    } catch (error) {
      const diagnostics = await page.evaluate(() => ({
        title: document.title,
        url: location.href,
        buttons: [...document.querySelectorAll("button")]
          .map((button) => button.innerText.trim())
          .filter(Boolean)
          .slice(0, 40),
        bodyText: document.body?.innerText?.slice(0, 4000) ?? "",
      }));
      logger("error", `Login selector timed out: ${JSON.stringify(diagnostics)}`);
      throw error;
    }

    await loginButton.click();

    let inputHandle;
    try {
      inputHandle = await page.waitForSelector(
        'xpath///input[@type="text" or not(@type)]',
        { visible: true, timeout: TIMEOUT }
      );
    } catch {
      inputHandle = await page.waitForSelector("input", {
        visible: true,
        timeout: TIMEOUT,
      });
    }

    await inputHandle.type(userUniqueID, { delay });

    const GO_SELECTOR =
      'xpath///button[contains(normalize-space(.), "Go") or contains(normalize-space(.), "Submit") or contains(normalize-space(.), "Continue") or contains(normalize-space(.), "Login") or contains(normalize-space(.), "Log in") or contains(normalize-space(.), "Sign in") or contains(normalize-space(.), "Get started")]';

    const goButton = await page.waitForSelector(GO_SELECTOR, {
      visible: true,
      timeout: TIMEOUT,
    });
    await goButton.click();
    logger("success", "✅ User submitted.");

    await page.waitForNetworkIdle({ idleTime: 1000, timeout: TIMEOUT }).catch(() => {});

    const shopResponse = await page.evaluate(() => ({
      title: document.title,
      url: location.href,
      bodyText: document.body?.innerText?.slice(0, 6000) ?? "",
    }));

    if (
      shopResponse.url.includes("me.miniclip.com/oauth2/authorize") &&
      /403|forbidden|blocked/i.test(`${shopResponse.title} ${shopResponse.bodyText}`)
    ) {
      throw new Error(`Miniclip OAuth rejected the browser request (403). URL: ${shopResponse.url}`);
    }

    try {
      await page.waitForSelector(".product-list-item", {
        visible: true,
        timeout: TIMEOUT,
      });
    } catch (error) {
      const diagnostics = await page.evaluate(() => ({
        title: document.title,
        url: location.href,
        bodyText: document.body?.innerText?.slice(0, 6000) ?? "",
        productLikeElements: [...document.querySelectorAll(
          '[class*="product"], [class*="reward"], [data-testid], main, [role="main"]'
        )]
          .slice(0, 80)
          .map((el) => ({
            tag: el.tagName,
            className: typeof el.className === "string" ? el.className : "",
            testId: el.getAttribute("data-testid"),
            text: (el.innerText || "").trim().slice(0, 180),
          })),
      }));
      logger("error", `Shop selector timed out: ${JSON.stringify(diagnostics)}`);
      throw new Error("Shop did not expose visible product cards.", { cause: error });
    }

    const rewards = [];
    const products = await page.$$(".product-list-item");
    logger("info", `💡 ${products.length} products found.`);

    for (const [index, product] of products.entries()) {
      const priceButton = await product.$("button");
      if (!priceButton) continue;

      const price = (await priceButton.evaluate((el) =>
        (el.textContent || el.innerText || "").replace(/\s+/g, " ").trim()
      )).toUpperCase();

      const imageElement = await product.$("img");
      const imageSrc = imageElement
        ? await imageElement.evaluate((img) => img.getAttribute("src"))
        : "";

      const nameElement = await product.$("h3");
      const name = nameElement
        ? await nameElement.evaluate((el) => el.textContent.trim())
        : "Unknown reward";

      const quantityElement = await product.$(".amount-text");
      const quantity = quantityElement
        ? await quantityElement.evaluate((el) => el.textContent.trim())
        : "";

      logger("info", `➡️ [${index + 1}/${products.length}] ${price || "(empty)"} ${name}`);

      // Never click items that are already marked as claimed.
      if (/\b(CLAIMED|COLLECTED|OWNED)\b/i.test(price)) {
        logger("debug", `Already collected; skipping: ${name}`);
        continue;
      }

      const isClaimable =
        /\b(FREE|CLAIM|GET IT|GET NOW)\b/i.test(price) ||
        /^0(?:\.0+)?$/.test(price);

      if (!isClaimable) continue;

      logger("info", `⏳ Claim attempt: ${name}`);
      await priceButton.click();

      // Wait for an observable state change. Do not call a click a claim.
      let verification = null;
      try {
        const handle = await page.waitForFunction(
          (card, previousText) => {
            if (!card.isConnected) return "reward-card-removed";

            const button = card.querySelector("button");
            if (!button) return "claim-button-removed";

            const currentText = (button.textContent || button.innerText || "")
              .replace(/\s+/g, " ")
              .trim()
              .toUpperCase();

            if (button.disabled || button.getAttribute("aria-disabled") === "true") {
              return "claim-button-disabled";
            }
            if (/\b(CLAIMED|COLLECTED|OWNED)\b/.test(currentText)) {
              return "claimed-label";
            }
            if (currentText !== previousText) {
              return `button-changed:${currentText}`;
            }

            const notices = [...document.querySelectorAll(
              '[role="alert"], [aria-live="polite"], [aria-live="assertive"]'
            )].map((el) => (el.innerText || "").trim()).join(" ");
            if (/\b(claimed|collected|received|success)\b/i.test(notices)) {
              return `confirmation:${notices.slice(0, 160)}`;
            }
            return false;
          },
          { timeout: CLAIM_VERIFY_TIMEOUT },
          product,
          price
        );
        verification = await handle.jsonValue();
        await handle.dispose();
      } catch {
        const claimDiagnostics = await product.evaluate((card) => ({
          cardText: (card.innerText || "").trim().slice(0, 400),
          buttonText: (card.querySelector("button")?.innerText || "").trim(),
          buttonDisabled: Boolean(card.querySelector("button")?.disabled),
          alerts: [...document.querySelectorAll(
            '[role="alert"], [aria-live="polite"], [aria-live="assertive"]'
          )].map((el) => (el.innerText || "").trim()).filter(Boolean).slice(0, 5),
        })).catch(() => ({ cardUnavailable: true }));
        logger("warn", `⚠️ Click sent but claim NOT verified: ${name}. UI: ${JSON.stringify(claimDiagnostics)}`);
      }

      if (verification) {
        rewards.push(makeRewardData(imageSrc, name, quantity));
        logger("success", `🎉 Verified claim: ${name} (${verification})`);
      } else {
        logger("warn", `No visible confirmation for ${name}; it will not be recorded as collected.`);
      }

      await new Promise((resolve) => setTimeout(resolve, 800));
    }

    if (rewards.length === 0) {
      throw new Error(
        "No rewards were verified as collected. Check the shop UI and workflow logs; clicks alone are not counted."
      );
    }

    logger("success", `Verified ${rewards.length} reward(s).`);
    return rewards;
  } finally {
    await browser.close();
    logger("info", "⎽ Browser closed.");
  }
};
