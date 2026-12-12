// Webhook for the Telegram bot @preflight_scanbot.
// Env: TELEGRAM_BOT_TOKEN (from BotFather), TELEGRAM_WEBHOOK_SECRET (any long random string).
// One-time setup, with the webhook secret or the bot token:
//   curl -X POST -H "x-telegram-bot-api-secret-token: $SECRET" "https://<host>/api/telegram?setup=1"
import { timingSafeEqual } from 'node:crypto'
import { isMintLike, resolveMint } from '../lib/resolve.js'
import { scanToken } from '../lib/scan.js'
import { HELP, formatReport, reportButtons, routeMessage } from '../lib/telegram.js'

// Values pasted into a dashboard often carry a stray newline, space or quotes.
const clean = (v) => String(v ?? '').trim().replace(/^["']|["']$/g, '').replace(/^bot(?=\d+:)/, '').trim()
const TOKEN = clean(process.env.TELEGRAM_BOT_TOKEN) || null
const SECRET = clean(process.env.TELEGRAM_WEBHOOK_SECRET) || null
const looksLikeToken = (v) => /^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(v)
const ok = () => new Response('ok')

function same(got, expected) {
  if (!expected || !got) return false
  const a = Buffer.from(clean(got))
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return r.json().catch(() => ({ ok: false }))
}

// Best effort, per warm instance: do not answer the same token twice in a row in one chat.
const recent = new Map()
function seenRecently(chatId, mint) {
  const key = `${chatId}:${mint}`
  const now = Date.now()
  for (const [k, t] of recent) if (now - t > 10 * 60_000) recent.delete(k)
  if (recent.has(key)) return true
  recent.set(key, now)
  return false
}

// Always the production alias, never the Host header: setup cannot be pointed anywhere else.
const PROD_HOST = process.env.VERCEL_PROJECT_PRODUCTION_URL || 'preflight-scan-xi.vercel.app'

async function setup(_host, { dropPending = true } = {}) {
  const url = `https://${PROD_HOST}/api/telegram`
  const results = await Promise.all([
    tg('setWebhook', { url, secret_token: SECRET, allowed_updates: ['message', 'channel_post'], drop_pending_updates: dropPending }),
    tg('setMyCommands', {
      commands: [
        { command: 'scan', description: 'Scan a token: address, link or $TICKER' },
        { command: 'help', description: 'What Preflight checks' },
      ],
    }),
    tg('setMyDescription', {
      description: 'Scan a Solana token before you buy it. Paste a contract address or a pump.fun, DEX Screener or Jupiter link and get a verdict in seconds. Data by CoinGecko.',
    }),
    tg('setMyShortDescription', { short_description: 'Scan a Solana token before you buy it. Data by CoinGecko.' }),
  ])
  return new Response(JSON.stringify({ webhook: url, results: results.map((r) => r.ok) }), {
    headers: { 'content-type': 'application/json' },
  })
}

export async function POST(request) {
  if (!TOKEN || !SECRET) return new Response('bot not configured', { status: 503 })
  const auth = request.headers.get('x-telegram-bot-api-secret-token')
  const u = new URL(request.url)
  // Setup accepts the webhook secret or the bot token itself: whoever holds the token can already reconfigure the bot.
  if (u.searchParams.get('setup')) {
    if (!same(auth, SECRET) && !same(auth, TOKEN)) {
      // Shapes only, never values: enough to tell which paste went wrong.
      const hint = { sent: auth ? (looksLikeToken(clean(auth)) ? 'a bot token' : `${clean(auth).length} chars, not a bot token`) : 'nothing', storedTokenLooksValid: looksLikeToken(TOKEN) }
      return new Response(`forbidden ${JSON.stringify(hint)}\n`, { status: 403 })
    }
    return setup(request.headers.get('host') || u.host)
  }
  if (!same(auth, SECRET)) return new Response('forbidden', { status: 403 })

  const update = await request.json().catch(() => null)
  const msg = update?.message ?? update?.channel_post
  if (!msg || msg.from?.is_bot) return ok()
  if (msg.chat?.type !== 'private') console.log('tg-chat', JSON.stringify({ id: msg.chat.id, type: msg.chat.type, title: msg.chat.title, username: msg.chat.username ?? null }))
  const route = routeMessage(msg)
  if (!route) return ok()

  const chat_id = msg.chat.id
  const reply = { chat_id, reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true }, link_preview_options: { is_disabled: true }, parse_mode: 'HTML' }
  try {
    if (route.action === 'chatid') {
      const c = msg.chat
      await tg('sendMessage', { ...reply, text: `Chat id: <code>${c.id}</code>\nType: ${c.type}${c.username ? `\nPublic link: https://t.me/${c.username}` : '\nNo public link'}` })
      return ok()
    }
    if (route.action === 'help') {
      await tg('sendMessage', { ...reply, text: HELP })
      return ok()
    }
    const r = await resolveMint(route.query.slice(0, 2000))
    if (!r || !isMintLike(r.mint)) {
      if (route.explicit) await tg('sendMessage', { ...reply, text: 'No Solana token found in that. Send a contract address, a link or $TICKER.' })
      return ok()
    }
    if (!route.explicit && seenRecently(chat_id, r.mint)) return ok()
    void tg('sendChatAction', { chat_id, action: 'typing' })
    const report = await scanToken(r.mint, { chart: false })
    if (!report) {
      if (route.explicit) await tg('sendMessage', { ...reply, text: 'That address is not a token on Solana.' })
      return ok()
    }
    await tg('sendMessage', { ...reply, text: formatReport(report), reply_markup: reportButtons(report) })
  } catch (e) {
    console.error('telegram scan failed', e?.message ?? e)
    if (route.explicit) await tg('sendMessage', { ...reply, text: 'Scan failed, try again in a moment.' }).catch(() => {})
  }
  // Always 200: a non-200 makes Telegram retry the same update.
  return ok()
}

// GET /api/telegram: is the webhook wired? Public on purpose, shows no secret.
export async function GET(request) {
  // ?connect=1 (re)registers our own webhook with our own secret: safe to leave open, it can only restore the right setting.
  if (TOKEN && SECRET && new URL(request.url).searchParams.get('connect')) await setup(null, { dropPending: false })
  if (!TOKEN) return new Response(JSON.stringify({ configured: false }), { headers: { 'content-type': 'application/json' } })
  const [me, info] = await Promise.all([tg('getMe', {}), tg('getWebhookInfo', {})])
  const w = info?.result ?? {}
  return new Response(
    JSON.stringify({
      bot: me?.result?.username ?? null,
      tokenAccepted: !!me?.ok,
      webhook: w.url || null,
      pending: w.pending_update_count ?? null,
      lastError: w.last_error_message ?? null,
      lastErrorAt: w.last_error_date ? new Date(w.last_error_date * 1000).toISOString() : null,
      allowedUpdates: w.allowed_updates ?? null,
    }),
    { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } },
  )
}
