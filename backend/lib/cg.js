// Server-side CoinGecko client. The API key never ships in the APK.
// - COINGECKO_API_PLAN=pro  (default with a key): pro-api.coingecko.com + x-cg-pro-api-key (Analyst / Lite / Pro)
// - COINGECKO_API_PLAN=demo: api.coingecko.com + x-cg-demo-api-key
// - no key: CoinGecko's public on-chain API (api.geckoterminal.com), for local development only.

const KEY = (process.env.COINGECKO_API_KEY || '').trim()
const PLAN = (process.env.COINGECKO_API_PLAN || 'pro').toLowerCase()
const IS_PRO = !!KEY && PLAN !== 'demo'

export function cgPlan() {
  return IS_PRO ? 'pro' : KEY ? 'demo' : 'public'
}

export class CgError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const cache = new Map()
const inflight = new Map()

function url(path) {
  // path is a CoinGecko API path, e.g. /onchain/networks/solana/tokens/{mint}
  if (KEY) return (IS_PRO ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3') + path
  if (path.startsWith('/onchain/')) return 'https://api.geckoterminal.com/api/v2' + path.slice('/onchain'.length)
  return 'https://api.coingecko.com/api/v3' + path
}

export async function cg(path, ttlSec = 60) {
  const hit = cache.get(path)
  if (hit && Date.now() - hit.at < ttlSec * 1000) return hit.data
  if (inflight.has(path)) return inflight.get(path)

  const p = (async () => {
    const headers = { accept: 'application/json' }
    if (KEY) headers[IS_PRO ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = KEY
    let lastErr
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(url(path), { headers })
        if (res.status === 429) {
          lastErr = new CgError(429, 'CoinGecko rate limit')
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)))
          continue
        }
        if (!res.ok) throw new CgError(res.status, `CoinGecko ${res.status} on ${path.split('?')[0]}`)
        const data = await res.json()
        cache.set(path, { at: Date.now(), data })
        return data
      } catch (e) {
        lastErr = e
        if (e instanceof CgError && e.status !== 429 && e.status < 500) break
      }
    }
    if (hit) return hit.data
    throw lastErr
  })()
  inflight.set(path, p)
  try {
    return await p
  } finally {
    inflight.delete(path)
  }
}

// Same call, but a 404 means "not found" rather than an error.
export async function cgMaybe(path, ttlSec) {
  try {
    return await cg(path, ttlSec)
  } catch (e) {
    if (e instanceof CgError && e.status === 404) return null
    throw e
  }
}
