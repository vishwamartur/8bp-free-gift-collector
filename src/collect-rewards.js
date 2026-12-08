import fs from "node:fs/promises";
import path from "node:path";
import puppeteer from "puppeteer";
import { logger } from "./logger.js";

const CLAIM_URL = "https://www.bbirdg.com/blogs/8-ball-pool-rewards/claim-free-daily-rewards";
const SUCCESS = /successfully claimed|rewards claimed|claim successful|successfully delivered|rewards delivered/i;
const ALREADY = /already claimed|already collected|already received/i;
const FAILURE = /invalid unique id|invalid player id|unable to claim|claim failed|something went wrong|please try again/i;

export const collectRewards = async (userUniqueID) => {
  if (!/^\d{6,15}$/.test(userUniqueID || "")) {
    throw new Error("EIGHT_BALL_POOL_UNIQUE_ID must contain 6–15 digits.");
  }

  await fs.mkdir("artifacts", { recursive: true });
  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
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

    const inputSelector = 'input:not([type="hidden"])';
    await page.waitForFunction((selector) => {
      return [...document.querySelectorAll(selector)].some(el =>
        el.getClientRects().length &&
        /1234567890|unique id|player id|ex:/i.test(el.placeholder || "")
      );
    }, { timeout: 30000 }, inputSelector);

    const idInput = await page.evaluateHandle((selector) =>
      [...document.querySelectorAll(selector)].find(el =>
        el.getClientRects().length &&
        /1234567890|unique id|player id|ex:/i.test(el.placeholder || "")
      ) || null, inputSelector);

    if (!idInput.asElement()) {
      throw new Error("BlackBird's visible Unique ID field was not found.");
    }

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

    if (!button.asElement()) {
      throw new Error("BlackBird's visible Claim Rewards button was not found.");
    }

    logger("info", "Submitting the Unique ID once through BlackBird's visible form.");
    await button.asElement().click();

    // Wait for a real terminal response. Generic 'Processing' text is not a result.
    await page.waitForFunction((patterns) => {
      const text = (document.body?.innerText || "").replace(/\s+/g, " ").trim();
      return patterns.some(pattern => new RegExp(pattern, "i").test(text));
    }, { timeout: 25000 }, [
      "successfully claimed|rewards claimed|claim successful|successfully delivered|rewards delivered",
      "already claimed|already collected|already received",
      "invalid unique id|invalid player id|unable to claim|claim failed|something went wrong|please try again"
    ]).catch(() => null);

    const pageText = await page.evaluate(() =>
      (document.body?.innerText || "").replace(/\s+/g, " ").trim()
    );
    const visibleMessages = await page.evaluate(() => {
      const selectors = '[role="alert"], [role="status"], [aria-live], .toast, .modal, [class*="toast"], [class*="modal"], [class*="alert"]';
      return [...document.querySelectorAll(selectors)]
        .filter(el => el.getClientRects().length)
        .map(el => (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .slice(-20);
    });

    const evidence = [dialogMessage, ...visibleMessages, pageText].filter(Boolean).join("\n");
    let result;
    if (SUCCESS.test(evidence)) {
      result = { status: "success", message: "BlackBird displayed a recognizable reward-claim success message. Verify the reward in-game as well." };
    } else if (ALREADY.test(evidence)) {
      result = { status: "already_claimed", message: "BlackBird reported that the reward was already claimed." };
    } else if (FAILURE.test(evidence)) {
      result = { status: "failed", message: "BlackBird displayed a claim error. Review the diagnostic artifact for the visible response." };
    } else {
      result = { status: "unverified", message: "No recognizable final claim result appeared. The claim is unverified; check BlackBird manually." };
    }

    await page.screenshot({ path: "artifacts/claim-debug.png", fullPage: true }).catch(() => {});
    await fs.writeFile("artifacts/claim-debug.txt", [
      "Result: " + result.status,
      "Dialog: " + (dialogMessage || "(none)"),
      "Visible status elements:",
      ...visibleMessages,
      "",
      "Visible page text:",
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
      const pageText = await page.evaluate(() => (document.body?.innerText || "").replace(/\s+/g, " ").trim()).catch(() => "");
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
