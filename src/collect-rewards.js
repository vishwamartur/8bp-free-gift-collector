import fs from "node:fs/promises";
import puppeteer from "puppeteer";
import { logger } from "./logger.js";

const CLAIM_URL = "https://www.bbirdg.com/blogs/8-ball-pool-rewards/claim-free-daily-rewards";
const RESPONSE_SELECTORS = [
  '[role="alert"]',
  '[role="status"]',
  '[aria-live="polite"]',
  '[aria-live="assertive"]',
  '.toast',
  '[class*="toast"]',
  '.swal2-popup',
  '[class*="alert"]',
  '[class*="notification"]',
  '[id*="message"]',
  '[class*="message"]'
].join(", ");

const SUCCESS = /successfully claimed|rewards claimed|claim successful|successfully delivered|rewards delivered|successful claim\s*:\s*\d+/i;
const ALREADY = /already claimed|already collected|already received/i;
const FAILURE = /invalid unique id|invalid player id|unable to claim|claim failed|something went wrong|please try again/i;

async function readVisibleResponses(page) {
  return page.evaluate((selectors) => {
    const normalize = value => (value || "").replace(/\s+/g, " ").trim();
    return [...document.querySelectorAll(selectors)]
      .filter(el => el.getClientRects().length)
      .map(el => normalize(el.innerText || el.textContent))
      .filter(text => text && text.length <= 600)
      .filter((text, index, all) => all.indexOf(text) === index)
      .slice(-20);
  }, RESPONSE_SELECTORS);
}

async function readVisibleClaimResult(page) {
  return page.evaluate(() => {
    const normalize = value => (value || "").replace(/\s+/g, " ").trim();
    const matches = [...document.querySelectorAll("body *")]
      .filter(el => el.getClientRects().length)
      .map(el => normalize(el.innerText || el.textContent))
      .filter(text => text.length >= 18 && text.length <= 1200)
      .filter(text => /successful claim\s*:\s*\d+/i.test(text));
    return matches.sort((a, b) => a.length - b.length)[0] || "";
  });
}

export const collectRewards = async (userUniqueID) => {
  if (!/^\d{6,15}$/.test(userUniqueID || "")) {
    throw new Error("EIGHT_BALL_POOL_UNIQUE_ID secret must contain 6–15 digits.");
  }

  await fs.mkdir("artifacts", { recursive: true });
  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"]
  });

  let page;
  let dialogMessage = "";
  const pageErrors = [];

  try {
    page = await browser.newPage();
    page.setDefaultTimeout(30000);
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("dialog", async dialog => {
      dialogMessage = dialog.message();
      await dialog.accept().catch(() => {});
    });
    await page.setUserAgent(
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    );
    await page.setExtraHTTPHeaders({ "Accept-Language": "en-US,en;q=0.9" });

    logger("info", "Opening BlackBird's public ID-only reward claim page.");
    await page.goto(CLAIM_URL, { waitUntil: "domcontentloaded", timeout: 45000 });

    // BlackBird's current page uses an account-linking flow rather than the old
    // public Unique ID form. Detect that change explicitly instead of waiting
    // 30 seconds for a field that no longer exists or attempting a login.
    const accountLinkingRequired = await page.evaluate(() =>
      [...document.querySelectorAll("button, a, [role=button]")]
        .some(el => el.getClientRects().length &&
          /connect my game/i.test((el.innerText || el.textContent || "").replace(/\\s+/g, " ").trim()))
    );
    if (accountLinkingRequired) {
      throw new Error(
        "BlackBird has replaced the ID-only claim form with a 'Connect my game' account-linking flow. " +
        "Manual game linking is required before automated claiming can continue; no login or game credentials were attempted."
      );
    }

    const inputSelector = 'input:not([type="hidden"])';
    await page.waitForFunction(selector => [...document.querySelectorAll(selector)].some(el =>
      el.getClientRects().length &&
      /1234567890|unique id|player id|ex:/i.test(el.placeholder || "")
    ), { timeout: 30000 }, inputSelector);

    const idInput = await page.evaluateHandle(selector =>
      [...document.querySelectorAll(selector)].find(el =>
        el.getClientRects().length &&
        /1234567890|unique id|player id|ex:/i.test(el.placeholder || "")
      ) || null, inputSelector);

    if (!idInput.asElement()) throw new Error("BlackBird's visible Unique ID field was not found.");

    await idInput.asElement().click();
    await idInput.asElement().type(userUniqueID, { delay: 25 });

    const button = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button, input[type="submit"], input[type="button"]')]
        .find(el => {
          if (!el.getClientRects().length || el.disabled) return false;
          const label = (el.innerText || el.value || el.textContent || "")
            .replace(/\s+/g, " ").trim().toLowerCase();
          return label.includes("claim rewards");
        }) || null
    );

    if (!button.asElement()) throw new Error("BlackBird's visible Claim Rewards button was not found.");

    logger("info", "Submitting the Unique ID once through BlackBird's visible form.");
    await button.asElement().click();

    // Wait for known response widgets or BlackBird's explicit success-result card.
    await page.waitForFunction(selectors => {
      const normalize = value => (value || "").replace(/\s+/g, " ").trim();
      const widgetMatch = [...document.querySelectorAll(selectors)].some(el => {
        if (!el.getClientRects().length) return false;
        const text = normalize(el.innerText || el.textContent);
        return text.length > 0 && text.length <= 600 &&
          /successfully claimed|rewards claimed|claim successful|successfully delivered|rewards delivered|already claimed|already collected|already received|invalid unique id|invalid player id|unable to claim|claim failed|something went wrong|please try again/i.test(text);
      });
      const claimCardMatch = [...document.querySelectorAll("body *")].some(el => {
        if (!el.getClientRects().length) return false;
        const text = normalize(el.innerText || el.textContent);
        return text.length >= 18 && text.length <= 1200 &&
          /successful claim\s*:\s*\d+/i.test(text);
      });
      return widgetMatch || claimCardMatch;
    }, { timeout: 25000 }, RESPONSE_SELECTORS).catch(() => null);

    const visibleMessages = await readVisibleResponses(page);
    const visibleClaimResult = await readVisibleClaimResult(page);
    const pageText = await page.evaluate(() =>
      (document.body?.innerText || "").replace(/\s+/g, " ").trim()
    );

    // Never classify from the full page text: it contains unrelated article copy.
    const evidence = [dialogMessage, visibleClaimResult, ...visibleMessages].filter(Boolean).join("\n");
    let result;
    if (SUCCESS.test(evidence)) {
      result = { status: "success", message: "BlackBird displayed a success response. Verify the reward in-game as well." };
    } else if (ALREADY.test(evidence)) {
      result = { status: "already_claimed", message: "BlackBird displayed an already-claimed response." };
    } else if (FAILURE.test(evidence)) {
      result = { status: "failed", message: "BlackBird displayed a claim error. Review the diagnostic artifact." };
    } else {
      result = { status: "unverified", message: "No recognizable response widget or dialog appeared. The claim result is unverified; check BlackBird manually." };
    }

    await page.screenshot({ path: "artifacts/claim-debug.png", fullPage: true }).catch(() => {});
    await fs.writeFile("artifacts/claim-debug.txt", [
      "Result: " + result.status,
      "Dialog: " + (dialogMessage || "(none)"),
      "Visible claim-result section:",
      visibleClaimResult || "(none)",
      "Visible response elements:",
      ...visibleMessages,
      "",
      "Visible page text (diagnostic only; not used for classification):",
      pageText.slice(-12000),
      "",
      "Page errors:",
      ...pageErrors
    ].join("\n"), "utf8");

    logger(result.status === "success" || result.status === "already_claimed" ? "success" : "error", result.message);
    return result;
  } catch (error) {
    if (page) {
      await page.screenshot({ path: "artifacts/claim-debug.png", fullPage: true }).catch(() => {});
      const pageText = await page.evaluate(() =>
        (document.body?.innerText || "").replace(/\s+/g, " ").trim()
      ).catch(() => "");
      await fs.writeFile("artifacts/claim-debug.txt", [
        "Automation error: " + error.message,
        "Dialog: " + (dialogMessage || "(none)"),
        "Visible page text:",
        pageText.slice(-12000),
        "Page errors:",
        ...pageErrors
      ].join("\n"), "utf8").catch(() => {});
    }
    throw error;
  } finally {
    await browser.close();
    logger("info", "Browser closed.");
  }
};
