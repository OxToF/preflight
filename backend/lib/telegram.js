// Pure helpers for @preflight_scanbot: when to answer a Telegram message, and how the verdict reads.
import { parseShared } from './resolve.js'

export const BOT_USERNAME = (process.env.TELEGRAM_BOT_USERNAME || 'preflight_scanbot').replace(/^@/, '')
export const APK_URL = 'https://preflight-scan-xi.vercel.app/'

const LEVEL = {
  danger: { emoji: '🔴', label: 'DANGER' },
  caution: { emoji: '🟡', label: 'CAUTION' },
  clear: { emoji: '🟢', label: 'CLEAR' },
}
const CHECK = { critical: '❌', warn: '⚠️', good: '✅', info: 'ℹ️' }

export const HELP = [
  '<b>Preflight</b> scans a Solana token before you buy it.',
  '',
  'Send me a contract address, a pump.fun / DEX Screener / Jupiter / CoinGecko link, or <code>/scan $TICKER</code>.',
  'In a group, I answer any message that contains a token address or link, and <code>/scan</code>.',
  '',
  'Mint and freeze authority, Token-2022 traps, liquidity, age, holders, sells, pumps and dumps. Data by CoinGecko.',
  'Community group, where verdicts shared from the app land: https://t.me/preflightscan',
  `Android app for the Solana Seeker: ${APK_URL}`,
].join('\n')

/**
 * Decides what to do with an incoming message.
 * Returns { action: 'help' } | { action: 'scan', query, explicit } | null (stay silent).
 * In groups, only addresses and links trigger a scan on their own, so the bot never answers plain chat.
 */
export function routeMessage(msg, botUsername = BOT_USERNAME) {
  const text = String(msg?.text ?? msg?.caption ?? '').trim()
  if (!text) return null
  const isPrivate = msg?.chat?.type === 'private'
  const cmd = text.match(/^\/([a-z_]+)(?:@([A-Za-z0-9_]+))?(?:\s+([\s\S]*))?$/i)
  if (cmd) {
    const [, name, target, rest = ''] = cmd
    if (target && target.toLowerCase() !== botUsername.toLowerCase()) return null
    const c = name.toLowerCase()
    if (c === 'start' || c === 'help') return { action: 'help' }
    if (c === 'chatid') return { action: 'chatid' }
    if (c === 'scan' || c === 'check') {
      const query = rest.trim() || String(msg?.reply_to_message?.text ?? msg?.reply_to_message?.caption ?? '').trim()
      return query ? { action: 'scan', query, explicit: true } : { action: 'help' }
    }
    return null
  }
  const mention = new RegExp(`@${botUsername}\\b`, 'i')
  if (isPrivate || mention.test(text)) {
    const query = text.replace(mention, '').trim()
    return query ? { action: 'scan', query, explicit: true } : { action: 'help' }
  }
  const p = parseShared(text)
  if (p && (p.kind === 'address' || p.kind === 'coin' || p.kind === 'dexscreener')) return { action: 'scan', query: text, explicit: false }
  return null
}

export function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Token names are written by whoever launched the token: keep Telegram from turning them into links or mentions. */
export function defang(s, max = 40) {
  return String(s ?? '')
    .slice(0, max)
    .replace(/\./g, '․')
    .replace(/@/g, '＠')
    .replace(/\//g, '∕')
}

export function fmtUsd(v) {
  if (v == null || !Number.isFinite(v)) return 'n/a'
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`
  if (v >= 1) return `$${v.toFixed(2)}`
  if (v <= 0) return '$0'
  return `$${v.toFixed(Math.min(20, 2 - Math.floor(Math.log10(v))))}`
}

export function fmtAge(h) {
  if (h == null || !Number.isFinite(h)) return 'age unknown'
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min old`
  if (h < 48) return `${Math.round(h)} h old`
  return `${Math.round(h / 24)} days old`
}

/** The reply: verdict, the checks that matter, a few numbers, the mint. HTML parse mode. */
export function formatReport(r) {
  const lv = LEVEL[r.verdict.level] ?? LEVEL.caution
  const bad = r.verdict.checks.filter((c) => c.level === 'critical' || c.level === 'warn')
  const shown = (bad.length ? bad : r.verdict.checks.filter((c) => c.level === 'good')).slice(0, 4)
  const name = defang(r.symbol || r.name)
  const lines = [
    `${lv.emoji} <b>${lv.label}</b> · <b>${esc(name)}</b> · risk ${r.verdict.score}/100`,
    `<i>${esc(r.verdict.headline)}</i>`,
    '',
    ...shown.map((c) => `${CHECK[c.level] ?? '•'} <b>${esc(c.title)}</b>${c.detail ? `: ${esc(c.detail)}` : ''}`),
  ]
  if (bad.length > shown.length) lines.push(`…and ${bad.length - shown.length} more`)
  const change = r.change24h == null ? '' : ` (${r.change24h > 0 ? '+' : ''}${r.change24h.toFixed(1)} % 24h)`
  lines.push(
    '',
    `Price ${fmtUsd(r.priceUsd)}${change} · Liquidity ${fmtUsd(r.liquidityUsd)} · ${fmtAge(r.ageHours)}`,
    `<code>${esc(r.mint)}</code>`,
    '',
    '<i>Data by CoinGecko. A reading of public data, not financial advice.</i>',
  )
  return lines.join('\n')
}

export function reportButtons(r) {
  const row = [{ text: 'Chart', url: r.links?.geckoterminal ?? `https://www.geckoterminal.com/solana/tokens/${r.mint}` }]
  if (r.links?.coingecko) row.push({ text: 'CoinGecko', url: r.links.coingecko })
  return { inline_keyboard: [row, [{ text: 'Get the Android app', url: APK_URL }]] }
}
