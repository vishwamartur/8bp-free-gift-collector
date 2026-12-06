# 8 Ball Pool Daily Reward Claim Monitor

Automates a narrowly scoped attempt to claim the visible, free **Daily Reward** on the official [8 Ball Pool shop](https://8ballpool.com/en/shop).

- Uses the player's numeric Unique ID through the shop's visible entry flow.
- Does not request or store a game password.
- Clicks only the exact visible **Claim** button inside a card titled **Daily Reward**.
- Does not click paid offers, other reward cards, or call private/undocumented endpoints.
- Treats a claim as successful only when the shop shows **"Successful claim."** and the card button changes to **"Claimed"**.
- Runs daily at 7:30 PM India time through GitHub Actions.

## Setup

1. Open **Settings → Secrets and variables → Actions**.
2. Create a repository secret named `EIGHT_BALL_POOL_UNIQUE_ID`.
3. Set its value to your numeric 8 Ball Pool Unique ID.
4. Open **Actions → Claim and monitor 8 Ball Pool Daily Reward → Run workflow** to test it.

See [SETUP.md](SETUP.md) for details.

Latest report: [REWARD_STATUS.md](REWARD_STATUS.md).

**Important:** This is visible browser automation, not a Miniclip-approved integration. Miniclip may restrict third-party automation; use it only if permitted by their rules. The workflow cannot guarantee a claim if the shop changes, the reward is unavailable, or the UI requires additional verification.
