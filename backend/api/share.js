// POST /api/share {"mint": "..."}: the Preflight app's "Post to the Preflight group" button.
// The bot posts the server-side verdict to the community group; the app then opens Telegram on that message.
// Nothing the user types reaches the group: only a mint, scanned here, so the worst abuse is a fresh verdict.
import { isMintLike } from '../lib/resolve.js'
import { scanToken } from '../lib/scan.js'
import { formatReport, reportButtons } from '../lib/telegram.js'
import { json } from './scan.js'

const TOKEN = process.env.TELEGRAM_BOT_TOKEN
// The group: a public @username or a numeric id. Env wins, so the group can change without a release.
export const GROUP = process.env.TELEGRAM_GROUP_CHAT || '-1005933795796' // Preflight Scan, t.me/preflightscan
export const GROUP_URL = process.env.TELEGRAM_GROUP_URL || 'https://t.me/preflightscan'

// Best effort per warm instance: one post per token per 10 minutes (later taps reuse it), and a cap per caller.
const posted = new Map()
const callers = new Map()
const TEN_MIN = 10 * 60_000

function limited(ip) {
  const now = Date.now()
  const hits = (callers.get(ip) ?? []).filter((t) => now - t < TEN_MIN)
  hits.push(now)
  callers.set(ip, hits)
  return hits.length > 5
}

function messageUrl(chat, messageId) {
  if (chat?.username) return `https://t.me/${chat.username}/${messageId}`
  const id = String(chat?.id ?? '').replace(/^-100/, '')
  return id ? `https://t.me/c/${id}/${messageId}` : GROUP_URL
}

export async function POST(request) {
  if (!TOKEN) return json({ error: 'Group sharing is not set up.' }, 503)
  const body = await request.json().catch(() => ({}))
  const mint = String(body?.mint ?? '')
  if (!isMintLike(mint)) return json({ error: 'Not a Solana token address.' }, 400)

  const prev = posted.get(mint)
  if (prev && Date.now() - prev.at < TEN_MIN) return json({ url: prev.url, group: GROUP_URL, reused: true })
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (limited(ip)) return json({ error: 'Too many posts for now, try again in a few minutes.' }, 429)

  try {
    const report = await scanToken(mint, { chart: false })
    if (!report) return json({ error: 'This address is not a token on Solana.' }, 404)
    const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      body: JSON.stringify({
        chat_id: GROUP,
        link_preview_options: { is_disabled: true },
        parse_mode: 'HTML',
        reply_markup: reportButtons(report),
        text: `📲 <i>Shared from the Preflight app</i>\n\n${formatReport(report)}`,
      }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    }).then((x) => x.json())
    if (!r?.ok) {
      console.error('share failed', r?.description)
      return json({ error: 'Could not post to the group right now.' }, 502)
    }
    const url = messageUrl(r.result.chat, r.result.message_id)
    posted.set(mint, { at: Date.now(), url })
    return json({ url, group: GROUP_URL })
  } catch (e) {
    console.error('share failed', e?.message ?? e)
    return json({ error: 'Could not post to the group right now.' }, 502)
  }
}
