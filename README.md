# 8 Ball Pool ID-Only Reward Claim

This workflow submits the player's numeric Unique ID through BlackBird's public daily reward page:

https://www.bbirdg.com/blogs/8-ball-pool-rewards/claim-free-daily-rewards

- Uses the visible page form only.
- Does not request a game password or Miniclip login.
- Does not call private or undocumented game endpoints.
- Runs daily at 7:30 PM India time through GitHub Actions.
- Writes `CLAIM_STATUS.md` only after the page displays a recognizable final result.

## Setup

1. Open **Settings → Secrets and variables → Actions**.
2. Create or update the repository secret `EIGHT_BALL_POOL_UNIQUE_ID` with your numeric player ID.
3. Open **Actions → Claim 8 Ball Pool rewards → Run workflow** to test it.
4. Check `CLAIM_STATUS.md` and verify the rewards inside your game.

**Important:** This is a first UI-based integration attempt. BlackBird may change its page markup or claim-result wording. A workflow success means the page showed a recognizable success message; always confirm the reward in-game.
