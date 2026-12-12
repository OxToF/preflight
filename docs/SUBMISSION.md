# Superteam Earn submission: Preflight

Track: Long Tail: Seeker Mobile Apps with CoinGecko Data

## Submission text (paste as is)

Preflight is a native Android app for Seeker that scans a Solana token before you buy it. Memecoins are bought on phones, seconds after a post on X or Telegram. Preflight lives at that moment: share the post or link to Preflight from any app (or copy the contract and switch back), and in two seconds you get a verdict, DANGER, CAUTION or CLEAR, with the reasons in plain words. If it is clean, you buy it in one tap with your Seeker wallet, and sell it back to SOL from the same screen.

The verdict comes from CoinGecko's on-chain data and the mint account itself: mint and freeze authority, Token-2022 traps (permanent delegate, transfer hook, transfer fee, non-transferable, default frozen, pausable), CoinGecko's honeypot flag plus a "nobody sold in 24 hours" check, liquidity, pool age, top-10 and developer holdings, price action, GeckoTerminal score, verified info and CoinGecko listing. Issued assets like stablecoins and tokenized stocks show their issuer controls as warnings rather than red flags. Preflight understands raw mints, pump.fun, DEX Screener, GeckoTerminal, Jupiter and CoinGecko links, and $tickers.

The buy is a SOL to token swap through Jupiter, signed with Mobile Wallet Adapter (Seed Vault on Seeker). Before the wallet opens, Preflight decodes the transaction and refuses it unless it spends exactly the SOL you chose, buys the scanned token, is paid and signed by you alone and calls only Jupiter and token programs. Price impact is shown, and a DANGER token needs an explicit "I accept I may lose everything" switch before the button unlocks. The Wallet tab shows your .skr domain and Seeker Genesis badge, and "Check my bags" scans every token you already hold. You feel the verdict through haptics, and Share posts it straight to the Preflight Scan Telegram group (or anywhere else).

The phone never holds the CoinGecko key: a small backend calls the API and caches it. CoinGecko endpoints: /onchain/networks/solana/tokens/{mint} (with top_pools), /tokens/{mint}/info, /tokens/multi, /pools/{pool}, /pools/{pool}/ohlcv, /onchain/search/pools, /trending_pools, /new_pools, /coins/{id}.

Repo: https://github.com/OxToF/preflight
APK: https://preflight-scan-xi.vercel.app (direct download: https://github.com/OxToF/preflight/releases/latest/download/preflight.apk)
Telegram: community group https://t.me/preflightscan and bot https://t.me/preflight_scanbot
Demo: https://youtube.com/shorts/C2yIBlXaUx4

## 3-minute demo script (on the Seeker or an emulator with the mock wallet)

**0:00 to 0:15, the problem.** "Every day someone in your group chat posts a contract. You have ten seconds and a wallet one tap away. Preflight is the check you run in those ten seconds."

**0:15 to 0:50, share from X.** In X (or Telegram), open a post with a fresh pump.fun token, tap Share, pick Preflight. The app opens on the verdict: DANGER, buzz, the red flags read out (mint authority, nobody sold, top 10 hold 90 %). Tap Share to send the verdict back.

**0:50 to 1:20, clipboard and links.** Copy a contract in the browser, switch back: "Scan what you copied". Then a DEX Screener link and $WIF in the search box. WIF: CLEAR with its good signs. TSLAx: CAUTION, "Issued asset".

**1:20 to 2:10, buy with Seed Vault.** On a CLEAR token, pick 0.05 SOL: amount out, price impact, route. Say what is checked before the wallet opens. Tap Buy, the wallet sheet opens, approve, "Confirming on Solana", Solscan link. Back on a DANGER token, the button is locked until the switch.

**2:10 to 2:40, Wallet.** .skr domain and Seeker verified badge, then "Check my bags": every holding with its verdict, tap one for the full report.

**2:40 to 3:00, close.** "CoinGecko data for the verdict, Seeker for the moment you need it, and a swap that is checked before you sign."

## Checklist

- [x] CoinGecko key in the Vercel project `preflight-scan` (`COINGECKO_API_KEY`, `COINGECKO_API_PLAN=pro` for the Analyst key, `demo` for a Demo key), then redeploy
- [x] Public GitHub repo `OxToF/preflight`
- [x] Release APK attached to a GitHub release, linked from the README
- [x] Tested on a device or emulator: share intent, scan, connect, buy (mainnet, small amount)
- [x] 2 to 4 screenshots in the README
- [x] Video of 3 minutes or less, showing the wallet flow
