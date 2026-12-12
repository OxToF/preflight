# Preflight: demo video script with voice-over (3:00)

Screen notes are for you; the VO lines are what you read, in English. About 400 words, a calm pace.

| Time | On screen | Voice-over |
|---|---|---|
| 0:00 | Preflight home, the Trending list | Someone in your group chat just posted a contract. You have ten seconds and a wallet one tap away. Preflight is the check you run in those ten seconds, on your Seeker. |
| 0:15 | Search box: type $TRUMP. The high-risk verdict opens, then scroll to "Top 10 wallets hold 88 %" | Take TRUMP. I type the ticker, and the app opens straight on the verdict. High risk. The phone buzzes. Nothing looks wrong at first: supply fixed, four million dollars of liquidity, almost two years of trading, close to seven hundred thousand holders. But ten wallets hold eighty eight percent of the supply. The people behind it own the market, and they can dump on everyone else. Every reason in plain words, from CoinGecko's on-chain data and from the mint account itself. One tap, and I send that verdict to the group. |
| 0:50 | Search box: paste a link, then type $WIF. CLEAR. Then TSLAx: CAUTION, "Issued asset" | It also reads what I copied: any pump.fun, DEX Screener, Jupiter or CoinGecko link, or just a ticker. WIF is clear: mint and freeze authority renounced, deep liquidity, three years of trading, two hundred sixty thousand holders. A tokenized stock like TSLAx gets caution. Its issuer can freeze it, and Preflight says so instead of calling it a scam. |
| 1:20 | WIF report, buy panel: 0.05 SOL, quote, Buy, Seed Vault sheet, approve, "Confirmed", Solscan link. Then a DANGER token: locked button and its switch | If it's clean, I can buy right here. I pick point zero five SOL, and Jupiter quotes the route and the price impact. Before my wallet even opens, Preflight decodes the transaction and refuses it unless it spends exactly this SOL, buys exactly this token, is paid and signed by me alone, and only calls Jupiter and token programs. I approve in Seed Vault, and it confirms on Solana. On a danger token, the button stays locked until I accept that I may lose everything. And when I want out, the Sell switch sends it back to SOL with the same checks. |
| 2:05 | Wallet tab, Check my bags | In the Wallet tab, Check my bags scans every token I already hold, so I know if something I bought last week has turned bad. |
| 2:30 | Telegram group: paste a contract, @preflight_scanbot replies | And for the group chats where calls actually happen, the same engine runs as a Telegram bot. Paste a contract, and Preflight answers with the verdict. |
| 2:50 | Preflight home, the shield icon, "Data provided by CoinGecko" | CoinGecko data for the verdict, the Seeker for the moment you need it, and a swap that's checked before you sign. That's Preflight. |

## Recording tips

- The buy scene is a real mainnet swap: keep about 0.06 SOL in the Seeker wallet.
- Screen capture of the phone: with the Seeker plugged in, `adb shell screenrecord --time-limit 180 /sdcard/preflight.mp4`, then `adb pull /sdcard/preflight.mp4`. Or the Seeker's own screen recorder.
- Record the VO afterwards over the footage: it is easier to read at a steady pace than to talk while tapping.
