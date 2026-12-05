import puppeteer from "puppeteer";

import { logger } from "./logger.js";
import { makeRewardData } from "./utils.js";

/**
 *
 * @param {string} userUniqueID
 * @returns {string[]}
 *
 */
export const collectRewards = async (userUniqueID) => {
  const pageUrl = "https://8ballpool.com/en/shop";
  const delay = 100;
  const BROWSER_ARGS = ["--no-sandbox", "--disable-setuid-sandbox"];
  const TIMEOUT = 15000;

  logger("debug", "🚀 Launching browser...");
  const browser = await puppeteer.launch({
    headless: true,
    slowMo: delay,
    args: BROWSER_ARGS,
  });

  try {
    const page = await browser.newPage();
    await page.setUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/102.0.0.0 Safari/537.36"
    );

    logger("info", `🌐 Navigating to ${pageUrl}`);
    await page.goto(pageUrl, { waitUntil: "networkidle2", timeout: TIMEOUT });
    logger("debug", `✅ Navigation complete, waiting for login button.`);

    // Avoid brittle absolute DOM paths. Match a visible button by its text.
    const LOGIN_SELECTOR = 'xpath///button[contains(normalize-space(.), "Login")]';
    logger("debug", `⏳ Waiting for selector: ${LOGIN_SELECTOR} (Timeout: ${TIMEOUT}ms)`);

    let loginButton;
    try {
      loginButton = await page.waitForSelector(LOGIN_SELECTOR, {
        visible: true,
        timeout: TIMEOUT,
      });
    } catch (error) {
      const pageDiagnostics = await page.evaluate(() => ({
        title: document.title,
        url: location.href,
        buttons: [...document.querySelectorAll("button")]
          .map((button) => button.innerText.trim())
          .filter(Boolean)
          .slice(0, 40),
        bodyText: document.body?.innerText?.slice(0, 4000) ?? "",
      }));
      logger("error", `Login selector timed out. Page diagnostics: ${JSON.stringify(pageDiagnostics)}`);
      throw error;
    }

    logger("debug", "🔍 Login button found, clicking.");
    await loginButton.click();

    // The form may contain a unique ID or field label; fall back to the first visible text input.
    let inputHandle;
    try {
      inputHandle = await page.waitForSelector(
        'xpath///input[@type="text" or not(@type)]',
        { visible: true, timeout: TIMEOUT }
      );
    } catch (error) {
      inputHandle = await page.waitForSelector("input", {
        visible: true,
        timeout: TIMEOUT,
      });
    }

    await inputHandle.type(userUniqueID, { delay });

    const GO_SELECTOR = 'xpath///button[contains(normalize-space(.), "Go") or contains(normalize-space(.), "Submit") or contains(normalize-space(.), "Continue")]';
    logger("debug", `⏳ Waiting for selector: ${GO_SELECTOR} (Timeout: ${TIMEOUT}ms)`);

    const goButton = await page.waitForSelector(GO_SELECTOR, {
      visible: true,
      timeout: TIMEOUT,
    });
    await goButton.click();
    logger("success", "✅ User logged in.");

    // The shop may render an empty state or a changed layout. Capture evidence
    // instead of assuming the old product-card class still exists.
    try {
      await page.waitForSelector(".product-list-item", {
        visible: true,
        timeout: TIMEOUT,
      });
    } catch (error) {
      const shopDiagnostics = await page.evaluate(() => ({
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
      logger("error", `Shop product selector timed out. Shop diagnostics: ${JSON.stringify(shopDiagnostics)}`);
      throw new Error("Shop did not expose visible product cards; see Shop diagnostics above.", { cause: error });
    }

    let rewards = [];
    const PRODUCTS_SELECTOR = ".product-list-item";
    logger("debug", `🔍 Searching for products with selector: ${PRODUCTS_SELECTOR}`);
    const products = await page.$$(PRODUCTS_SELECTOR);
    const N = products.length;

    logger("info", `💡 ${N} products found.`);

    for (const [index, product] of products.entries()) {
      logger("debug", `➡️ Processing product [${index + 1}/${N}]`);

      const priceButton = await product.$("button");
      if (!priceButton) {
        logger("debug", `💰 Product [${index + 1}/${N}] skipped. No button found.`);
        continue;
      }

      const price = (await priceButton.evaluate((el) => el.textContent.trim())).toUpperCase();

      const imageElement = await product.$("img");
      const imageSrc = imageElement
        ? await imageElement.evaluate((i) => i.getAttribute("src"))
        : "";

      const nameElement = await product.$("h3");
      const name = nameElement
        ? await nameElement.evaluate((el) => el.textContent.trim())
        : "Unknown reward";

      const quantityElement = await product.$(".amount-text");
      let quantity = "";

      if (quantityElement) {
        quantity = await quantityElement.evaluate((el) => el.textContent.trim());
      }

      logger("info", `🚲 [${index + 1}/${N}] ${price} ${name}`);

      if (price === "FREE" || price === "CLAIMED") {
        logger("info", `⏳ Claiming: [${index + 1}/${N}]`);
        await priceButton.click();
        rewards.push(makeRewardData(imageSrc, name, quantity));
        logger("success", `🎉 Claimed: [${index + 1}/${N}]`);
      } else {
        logger("debug", `💰 Product [${index + 1}/${N}] skipped. Price: ${price}`);
      }
    }

    if (rewards.length === 0) {
      logger("warn", "⚠️ No free rewards found.");
      throw new Error("No rewards found");
    }

    return rewards;
  } finally {
    await browser.close();
    logger("info", "⎽ Browser closed.");
  }
};
