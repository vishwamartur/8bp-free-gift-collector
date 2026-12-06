# Setup

## 1. Add your Unique ID as a repository secret

1. Open this repository on GitHub.
2. Go to **Settings → Secrets and variables → Actions**.
3. Select **New repository secret**.
4. Set the name to `EIGHT_BALL_POOL_UNIQUE_ID`.
5. Set the value to your numeric 8 Ball Pool Unique ID and save.

Do not commit your Unique ID to a source file. The old `src/username.txt` file is intentionally blank.

## 2. Run the claim workflow

1. Open the **Actions** tab.
2. Select **Claim and monitor 8 Ball Pool Daily Reward**.
3. Select **Run workflow**.

The scheduled run is configured for 7:30 PM Asia/Kolkata daily.

## 3. Verify the result

The workflow updates [REWARD_STATUS.md](REWARD_STATUS.md). A successful Daily Reward claim requires both the shop's **"Successful claim."** message and the card's **"Claimed"** button state. If the claim is not available, the workflow records the state it can observe.

## Scope and limitations

The script uses the official shop's visible Unique ID entry flow and clicks only the visible **Claim** button on a card titled **Daily Reward**. It does not submit requests to undocumented/private endpoints, interact with paid offers, or store a password.

This is third-party browser automation, not a Miniclip-approved integration. Check Miniclip's rules before using it; account restrictions are possible if such automation is not permitted. Website changes or additional verification can cause the workflow to fail safely.
