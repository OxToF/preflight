// Finds which Solana token a piece of shared text is about: a mint, a pool, a link from
// pump.fun / DEX Screener / GeckoTerminal / CoinGecko / Birdeye / Jupiter / Solscan, or a $TICKER.
import { cg, cgMaybe } from './cg.js'

const B58 = /[1-9A-HJ-NP-Za-km-z]{32,44}/g
const SOL = 'So11111111111111111111111111111111111111112'
const QUOTES = new Set([
  SOL,
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
])

export function isMintLike(s) {
  return typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)
}

/** Pure parsing step: what the text points at, before any network call. */
export function parseShared(text) {
  const t = String(text || '').trim()
  if (!t) return null
  let m
  if ((m = t.match(/coingecko\.com\/(?:[a-z-]+\/)?coins\/([a-z0-9-]+)/i)))
    return { kind: 'coin', id: m[1].toLowerCase() }
  // DEX Screener lowercases its links, which breaks a case-sensitive base58 address (and can even add an 'l').
  if ((m = t.match(/dexscreener\.com\/solana\/([A-Za-z0-9]{32,44})/i))) {
    return isMintLike(m[1]) && m[1] !== m[1].toLowerCase()
      ? { kind: 'address', address: m[1] }
      : { kind: 'dexscreener', id: m[1].toLowerCase() }
  }
  if ((m = t.match(/geckoterminal\.com\/solana\/pools\/([1-9A-HJ-NP-Za-km-z]{32,44})/)))
    return { kind: 'address', address: m[1] }
  if ((m = t.match(/jup\.ag\/[^\s]*?(?:buy=|-|\/)([1-9A-HJ-NP-Za-km-z]{32,44})/)))
    return { kind: 'address', address: m[1] }
  const addrs = (t.match(B58) || []).filter((a) => !QUOTES.has(a))
  if (addrs.length) return { kind: 'address', address: addrs[0] }
  if ((m = t.match(/\$([A-Za-z][A-Za-z0-9]{1,14})\b/)) || (m = t.match(/^([A-Za-z][A-Za-z0-9 ]{1,24})$/)))
    return { kind: 'search', query: m[1].trim() }
  return null
}

const baseOf = (pool) => pool?.relationships?.base_token?.data?.id?.replace(/^solana_/, '')
const quoteOf = (pool) => pool?.relationships?.quote_token?.data?.id?.replace(/^solana_/, '')

/** Returns { mint, via } or null. */
export async function resolveMint(text) {
  const p = parseShared(text)
  if (!p) return null
  if (p.kind === 'coin') {
    const coin = await cgMaybe(
      `/coins/${encodeURIComponent(p.id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false`,
      3600,
    )
    const mint = coin?.platforms?.solana
    return mint ? { mint, via: 'coingecko' } : null
  }
  if (p.kind === 'dexscreener') {
    // Recover the real casing: DEX Screener's search matches a lowercased pair or token address.
    const res = await fetch(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(p.id)}`)
      .then((r) => r.json())
      .catch(() => null)
    const pairs = (res?.pairs ?? []).filter((x) => x.chainId === 'solana')
    const hit =
      pairs.find((x) => x.pairAddress?.toLowerCase() === p.id) ??
      pairs.find((x) => x.baseToken?.address?.toLowerCase() === p.id || x.quoteToken?.address?.toLowerCase() === p.id)
    if (!hit) return null
    if (hit.quoteToken?.address?.toLowerCase() === p.id) return { mint: hit.quoteToken.address, via: 'dexscreener' }
    const base = hit.baseToken?.address
    return { mint: QUOTES.has(base) ? hit.quoteToken?.address : base, via: 'dexscreener' }
  }
  if (p.kind === 'address') {
    // A token first; if it is not one, maybe a pool (DEX Screener and GeckoTerminal links are pools).
    const tok = await cgMaybe(`/onchain/networks/solana/tokens/${p.address}`, 120)
    if (tok?.data) return { mint: p.address, via: 'token' }
    const pool = await cgMaybe(`/onchain/networks/solana/pools/${p.address}`, 120)
    if (pool?.data) {
      const base = baseOf(pool.data)
      const mint = QUOTES.has(base) ? quoteOf(pool.data) : base
      return mint ? { mint, via: 'pool' } : null
    }
    return { mint: p.address, via: 'unknown' }
  }
  const res = await cg(`/onchain/search/pools?query=${encodeURIComponent(p.query)}&network=solana`, 300)
  const pools = (res?.data ?? []).filter(
    (x) => x.relationships?.network?.data?.id === 'solana' || x.id?.startsWith('solana_'),
  )
  const best = pools[0]
  if (!best) return null
  const base = baseOf(best)
  return { mint: QUOTES.has(base) ? quoteOf(best) : base, via: 'search' }
}
