# Setup

## 1. Add your Unique ID as a repository secret

1. Open this repository on GitHub.
2. Go to **Settings → Secrets and variables → Actions**.
3. Select **New repository secret**.
4. Set the name to `EIGHT_BALL_POOL_UNIQUE_ID`.
5. Set the value to your numeric 8 Ball Pool Unique ID and save.

Do not commit your Unique ID to a source file. The old `src/username.txt` file is intentionally blank.

## 2. Run the monitor

1. Open the **Actions** tab.
2. Select **Monitor 8 Ball Pool rewards**.
3. Select **Run workflow**.

The scheduled run is configured for 7:30 PM Asia/Kolkata daily.

## 3. Read the report

The workflow updates [REWARD_STATUS.md](REWARD_STATUS.md) with reward names and statuses visible in the official shop.

## Scope and limitation

This workflow is read-only. The latest claim attempt reached the shop's "Please login to continue with the purchase" prompt, so the Unique ID-only flow cannot complete a claim. It does not click Claim, submit private requests, or bypass the shop's login requirement.
