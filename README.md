# 8 Ball Pool Reward Monitor

A read-only daily reward availability monitor for the official [8 Ball Pool shop](https://8ballpool.com/en/shop).

- Uses the player's numeric Unique ID through the visible shop flow.
- Does not request or store a game password.
- Does not click Claim, automate authenticated actions, or call private/undocumented endpoints.
- Records reward states visible in the shop.
- Runs daily at 7:30 PM India time through GitHub Actions.

## Setup

1. Open **Settings → Secrets and variables → Actions**.
2. Create a repository secret named `EIGHT_BALL_POOL_UNIQUE_ID`.
3. Set its value to your numeric 8 Ball Pool Unique ID.
4. Open **Actions → Monitor 8 Ball Pool rewards → Run workflow** to test it.

See [SETUP.md](SETUP.md) for details.

Latest report: [REWARD_STATUS.md](REWARD_STATUS.md).

**Important:** The latest claim attempt showed the shop's "Please login to continue with the purchase" prompt. An ID-only automated claim is therefore not working in this flow. This repository currently monitors availability only; it does not claim rewards.
