// POST /api/trade {"signature", "mint", "side": "buy" | "sell"}: announces a trade made in the Preflight app in the community group.
// The server reads the transaction from the chain and only posts a real, recent, successful Jupiter buy of that token.
// Anonymous on purpose: no wallet, no amount, so a message cannot be traced back to someone's address.
// DANGER tokens are never announced, and a token is announced at most once an hour, so nobody can buy their own
// rug through the app to advertise it here.
import { isMintLike } from '../lib/resolve.js'
import { rpc, scanToken } from '../lib/scan.js'
import { esc, defang, fmtUsd, reportButtons } from '../lib/telegram.js'
import { readTrade } from '../lib/trade.js'
import { GROUP } from './share.js'
import { json } from './scan.js'

const TOKEN = process.env.TELEGRAM_BOT_TOKEN
const HOUR = 60 * 60_000
const seenSigs = new Map()
const lastByMint = new Map()
const EMOJI = { caution: '🟡', clear: '🟢', danger: '🔴' }

async function getTx(signature) {
  // A just-confirmed transaction can take a few seconds to be served by getTransaction.
  for (let i = 0; i < 5; i++) {
    const tx = await rpc('getTransaction', [
      signature,
      { commitment: 'confirmed', encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 },
    ]).catch(() => null)
    if (tx) return tx
    await new Promise((r) => setTimeout(r, 1500))
  }
  return null
}

export async function POST(request) {
  if (!TOKEN) return json({ announced: false, reason: 'not set up' }, 503)
  const body = await request.json().catch(() => ({}))
  const mint = String(body?.mint ?? '')
  const signature = String(body?.signature ?? '')
  const side = body?.side === 'sell' ? 'sell' : 'buy'
  if (!isMintLike(mint) || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature))
    return json({ announced: false, reason: 'bad input' }, 400)
  const now = Date.now()
  for (const [k, t] of seenSigs) if (now - t > HOUR) seenSigs.delete(k)
  if (seenSigs.has(signature)) return json({ announced: false, reason: 'already seen' })
  seenSigs.set(signature, now)
  const rateKey = `${side}:${mint}`
  if (now - (lastByMint.get(rateKey) ?? 0) < HOUR) return json({ announced: false, reason: 'announced recently' })

  try {
    const trade = readTrade(await getTx(signature), mint, side, { now })
    if (!trade.ok) {
      if (trade.reason === 'not found') seenSigs.delete(signature) // not indexed yet: allow a retry
      return json({ announced: false, reason: trade.reason })
    }
    const r = await scanToken(mint, { chart: false })
    if (!r) return json({ announced: false, reason: 'not a token' })
    // A buy of a DANGER token is never advertised; a sell of one is, since getting out is the news.
    if (side === 'buy' && r.verdict.level === 'danger')
      return json({ announced: false, reason: 'danger tokens are not announced' })

    const name = esc(defang(r.symbol || r.name))
    const text = [
      side === 'buy'
        ? `🛒 Someone just bought <b>${name}</b> through Preflight`
        : `💸 Someone just sold <b>${name}</b> through Preflight`,
      `${EMOJI[r.verdict.level] ?? '🟡'} ${r.verdict.level.toUpperCase()} · risk ${r.verdict.score}/100 · liquidity ${fmtUsd(r.liquidityUsd)}`,
      `<code>${esc(mint)}</code>`,
      '',
      side === 'buy'
        ? 'Scanned before buying. Holding it too? Seen something we missed?'
        : 'Taking profit or getting out? Tell the group why.',
    ].join('\n')
    const sent = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      body: JSON.stringify({
        chat_id: GROUP,
        link_preview_options: { is_disabled: true },
        parse_mode: 'HTML',
        reply_markup: reportButtons(r),
        text,
      }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    }).then((x) => x.json())
    if (!sent?.ok) {
      console.error('trade announce failed', sent?.description)
      return json({ announced: false, reason: 'telegram refused' }, 502)
    }
    lastByMint.set(rateKey, now)
    return json({ announced: true })
  } catch (e) {
    console.error('trade announce failed', e?.message ?? e)
    return json({ announced: false, reason: 'error' }, 502)
  }
}
