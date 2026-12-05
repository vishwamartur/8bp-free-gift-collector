# Setup

## 1. Add your Unique ID as a repository secret

1. Open this repository on GitHub.
2. Go to **Settings → Secrets and variables → Actions**.
3. Select **New repository secret**.
4. Set the name to `EIGHT_BALL_POOL_UNIQUE_ID`.
5. Set the value to your numeric 8 Ball Pool Unique ID and save.

Do not commit your Unique ID to a source file. The old `src/username.txt` file is now intentionally blank.

## 2. Run the monitor

1. Open the **Actions** tab.
2. Select **Monitor 8 Ball Pool rewards**.
3. Select **Run workflow**.

The scheduled run is configured for 7:30 PM Asia/Kolkata daily.

## 3. Read the report

The workflow updates [REWARD_STATUS.md](REWARD_STATUS.md) with reward names and the status shown by the official shop.

## Scope and limitations

This project uses the official shop's visible Unique ID entry flow. It does not request a password, click reward claim controls, automate a third-party claim service, or call undocumented endpoints. A reward marked **available** has not been claimed by this monitor.
