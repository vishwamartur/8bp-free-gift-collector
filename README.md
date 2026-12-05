# 8 Ball Pool Reward Monitor

A read-only daily reward availability monitor for the official [8 Ball Pool shop](https://8ballpool.com/en/shop).

- Uses your 8 Ball Pool Unique ID only.
- Does not ask for or store your game password.
- Does not click Claim, call undocumented/private endpoints, or bypass Miniclip controls.
- Records rewards as **available**, **claimed**, or **unavailable** only when the official shop UI provides matching evidence.
- Runs daily at 7:30 PM India time through GitHub Actions.

## Setup

1. Open **Settings → Secrets and variables → Actions** in this repository.
2. Create a repository secret named `EIGHT_BALL_POOL_UNIQUE_ID`.
3. Set its value to your numeric 8 Ball Pool Unique ID.
4. Open **Actions → Monitor 8 Ball Pool rewards → Run workflow** to test it.

See [SETUP.md](SETUP.md) for details.

Latest report: [REWARD_STATUS.md](REWARD_STATUS.md).

**Note:** This project monitors the official shop. It does not automatically claim rewards. An ID-only claim API has not been established as an officially supported Miniclip mechanism.
