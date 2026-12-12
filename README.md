# Preflight: scan a Solana token before you buy it

**Someone shills a token on X or Telegram. Share the post to Preflight and get a verdict in two seconds: DANGER, CAUTION or CLEAR, with the reasons in plain words. If it is clean, buy it in one tap with your Seeker wallet, through a swap Preflight checks before your wallet opens.**

Native Android app for Solana Seeker (Expo + React Native, from the official `expo-kit-wallet` template), built for the *Long Tail: Seeker Mobile Apps with CoinGecko Data* track (Superteam Earn × CoinGecko × Solana Mobile). The whole project was built from 10 December 2026.

> Download: [preflight-scan-xi.vercel.app](https://preflight-scan-xi.vercel.app) (APK) · Telegram: [Preflight Scan group](https://t.me/preflightscan) and [@preflight_scanbot](https://t.me/preflight_scanbot) · Backend (CoinGecko proxy): `https://preflight-scan-xi.vercel.app/api/health` · Demo video: [youtube.com/shorts/C2yIBlXaUx4](https://youtube.com/shorts/C2yIBlXaUx4)

## Screenshots

Real captures on a Solana Seeker, live data.

| Home: trending and just launched | DANGER: a fake TRUMP 18 minutes old | CLEAR: WIF | Buy, checked before signing |
|---|---|---|---|
| ![Home](docs/home.png) | ![Danger](docs/danger.png) | ![Clear](docs/clear.png) | ![Buy](docs/buy.png) |

## Why a phone app

Memecoins are bought on phones, seconds after a post. The moment of risk is when you have a contract address in your clipboard and a wallet one tap away. Preflight lives exactly there:

- **Share sheet:** share any X post, Telegram message, pump.fun / DEX Screener / GeckoTerminal / Jupiter / CoinGecko link, or a raw contract to Preflight. It finds the token and scans it.
- **Clipboard:** copied a contract address in another app? Preflight offers to scan it when you switch back.
- **Haptics:** you feel the verdict (error buzz for DANGER) before you read it.
- **One-tap buy and sell** through Mobile Wallet Adapter (Seed Vault on Seeker), with a hard gate on buying DANGER tokens. Selling back to SOL (25 %, 50 % or all) goes through the same pre-sign checks.
- **Share the verdict** back to the group chat, from the native share sheet.

## What it checks

`backend/lib/verdict.js`, a pure function with unit tests. Each check is a red flag, a warning or a good sign, in plain words.

| Check | Source | Red flag when |
|---|---|---|
| Mint authority | Mint account (RPC), CoinGecko `mint_authority` as fallback | still set: supply can be printed |
| Freeze authority | Mint account, CoinGecko `freeze_authority` | still set: your tokens can be frozen |
| Token-2022 traps | Mint account extensions | permanent delegate, transfer hook, non-transferable, default frozen, pausable, transfer fee ≥ 10 % (warning below) |
| Honeypot | CoinGecko `is_honeypot`, plus 24h buys vs sells on the main pool | flagged, or ≥ 20 buys and 0 sells in 24 h |
| Liquidity | CoinGecko `total_reserve_in_usd` | under $5K (warning under $50K) |
| Age | `pool_created_at` of the top pools | warning under 72 h |
| Holder concentration | CoinGecko holders distribution | top 10 ≥ 80 % (warning ≥ 50 %) |
| Developer bag | CoinGecko `developer_holding_percentage` | ≥ 20 % (warning ≥ 5 %) |
| Price action | 24 h change on the main pool | warning above +300 % or below -70 % |
| Reputation | GeckoTerminal score, verified info, CoinGecko listing, socials | warning when the score is under 30 or there are no socials |

Risk score: +40 per red flag, +12 per warning, -5 per good sign, clamped to 0–100. Any red flag gives **DANGER**, a score of 25 or more, or two warnings, gives **CAUTION**, anything else **CLEAR** ("no red flags found", never "safe").

Issued assets (stablecoins, tokenized stocks, LSTs) keep mint, freeze and delegate controls on purpose. When a token is listed on CoinGecko, has verified info and over $500K of liquidity, those controls show as warnings with an "Issued asset: you trust the issuer, not the code" note instead of red flags. TSLAx shows that way; a fresh pump.fun clone with a mint authority does not.

## How the CoinGecko API is used

The phone never holds the API key. The app calls a small backend (`backend/`, Vercel functions) that calls CoinGecko server-side, caches responses and shares in-flight requests.

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/tokens/{mint}?include=top_pools` | Price, FDV, market cap, total liquidity, 24h volume, and the token's top pools (age, buys and sells, price change) |
| `/onchain/networks/solana/tokens/{mint}/info` | Mint and freeze authority flags, honeypot flag, holder count and distribution, developer holding, GeckoTerminal score, verified status, socials, CoinGecko id |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour` | 72-hour price line on the report |
| `/onchain/networks/solana/pools/{pool}` | Turns a DEX Screener or GeckoTerminal pool link into the token it trades |
| `/onchain/search/pools?network=solana` | Finds the token behind a `$TICKER` |
| `/coins/{id}` (platforms) | Turns a CoinGecko coin link into its Solana mint |
| `/onchain/networks/solana/trending_pools` · `/new_pools` | Home feed: "Trending on Solana" and "Just launched", with first-glance flags |

Data is attributed to CoinGecko on every screen that shows it. Without a key the backend uses CoinGecko's public on-chain API (GeckoTerminal), rate limited, for local development only.

## How Solana Mobile is used

- **Template:** generated with `npx solana-mobile@latest create preflight --template expo-kit-wallet` (Expo, React Native, Solana Kit, Wallet UI).
- **Mobile Wallet Adapter:** connect, and sign-and-send of the swap through `@wallet-ui/react-native-kit` (`signAndSendTransaction` with the RPC `minContextSlot`). On Seeker this is Seed Vault.
- **Checked before signing** (`src/features/scan/data-access/jupiter.ts`): Jupiter builds a SOL → token swap. Before the wallet opens, Preflight decodes the transaction and refuses it unless the quote spends exactly the chosen SOL and buys the scanned mint, the fee payer is your wallet, it needs no other signer, and it only calls Jupiter, SPL Token, Token-2022, associated token accounts, compute budget and the system program. Program ids cannot come from lookup tables, so the static keys cover every instruction. The app then waits for on-chain confirmation and links the transaction on Solscan.
- **Seeker identity:** the Wallet tab shows the wallet's `.skr` domain and a "Seeker verified" badge when it holds the Seeker Genesis Token.
- **On-chain reads:** the backend reads the mint account (`getAccountInfo`, `jsonParsed`) for authorities and Token-2022 extensions.
- **Network:** scans read mainnet. Buying needs the Mainnet cluster (the default); Devnet and Testnet stay selectable in Settings for the wallet tools.

## Run it

Requirements: Node 20+, JDK 17, Android SDK (see `npx solana-mobile doctor`).

```bash
git clone https://github.com/OxToF/preflight && cd preflight
npm install
cp .env.example .env        # optional: your own backend URL and RPC
npm run android             # dev build on a device or emulator
```

Backend:

```bash
cd backend
cp .env.example .env.local  # COINGECKO_API_KEY + COINGECKO_API_PLAN
npm test                    # verdict rules and link parsing
npm run dev                 # http://localhost:8787/api/scan?q=<mint or link>
```

Point the app at it with `EXPO_PUBLIC_API_URL=http://<your LAN IP>:8787` in `.env`. Deploy the backend by importing the repo in Vercel with `backend` as the root directory and the same variables.

Install the release APK and try it on an emulator with the [Mock MWA Wallet](https://github.com/solana-mobile/mock-mwa-wallet) (connect and sign work; a mainnet buy needs SOL).

## Telegram bot: @preflight_scanbot

The same verdict engine answers in Telegram groups, where most calls get shared: [t.me/preflight_scanbot](https://t.me/preflight_scanbot). Its home is the community group [Preflight Scan](https://t.me/preflightscan).

- **From the app, Share defaults to the group.** "Post to group" has the bot post the verdict to Preflight Scan (`backend/api/share.js`), then opens Telegram on that message; "Elsewhere…" is the usual Android share sheet. The app sends only the mint: the server scans it and writes the message, so nobody can post anything but a verdict, at most 5 per person per 10 minutes.
- **Buys and sells are announced in the group, anonymously.** After a confirmed buy or sell (switch above the button, on by default), the server reads the transaction from the chain (`backend/api/trade.js`, `lib/trade.js`) and posts "someone just bought X" or "someone just sold X" with the verdict, never the wallet or the amount. Only a real, recent, successful Jupiter swap of that token in that direction counts; buys of DANGER tokens are never announced and a token is announced at most once an hour, so nobody can buy their own rug through the app to advertise it.

- In a group, it replies to any message that contains a Solana token address or a pump.fun, DEX Screener, GeckoTerminal, Jupiter or CoinGecko link. Plain chat and bare $TICKERs never trigger it, and it does not repeat itself when the same token is posted again.
- `/scan <address, link or $TICKER>`, or `/scan` in reply to a message, works anywhere. In a private chat, any text is scanned.
- Each reply carries the verdict, the checks that matter, price, liquidity and age, the mint, and buttons to the chart and the Android app.
- Token names come from whoever launched the token, so the bot defangs them before display: a name like `claim at evil.com` cannot become a link.

For it to see addresses in a group without being called, turn privacy mode off in @BotFather (`/setprivacy`, Disable), then remove and re-add the bot to the group. The webhook lives in `backend/api/telegram.js` and checks Telegram's secret token header on every update.

## Honest limits

- A verdict reads public data. A CLEAR token can still go to zero; a DANGER token can be legitimate. The app says so on every report.
- Top-10 holder shares include liquidity pool accounts, so they overstate concentration for some tokens.
- CoinGecko's honeypot flag is often "unknown" on Solana; the 24 h buys-versus-sells check is the fallback.
- The release APK in this repo is for testing; a dApp Store release needs its own signing key.

## Project layout

```
src/features/scan/         Scan home, report, buy panel, Jupiter checks, API client
src/app/(scan)/            Scan tab routes (home, report)
src/app/+native-intent.tsx Routes Android share intents to the Scan screen
backend/api/               scan, feed, wallet, health, telegram (Vercel functions)
backend/lib/verdict.js     The rules, pure and unit-tested
backend/lib/resolve.js     Finds the token in shared text (links, pools, $tickers)
backend/lib/cg.js          CoinGecko client: key, cache, retries
backend/lib/telegram.js    When the bot answers, and how a verdict reads in Telegram
```

Data provided by [CoinGecko](https://www.coingecko.com/en/api).
