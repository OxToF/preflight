import { isMintLike, resolveMint } from '../lib/resolve.js'
import { scanToken } from '../lib/scan.js'

// GET /api/scan?q=<mint, link, pool, $TICKER or any shared text>
export async function GET(request) {
  const q = new URL(request.url).searchParams.get('q')?.slice(0, 2000) ?? ''
  try {
    const r = await resolveMint(q)
    if (!r || !isMintLike(r.mint)) return json({ error: 'No Solana token found in that text.' }, 404)
    const report = await scanToken(r.mint)
    if (!report) return json({ error: 'This address is not a token on Solana.' }, 404)
    return json({ ...report, resolvedVia: r.via }, 200, 60)
  } catch (e) {
    return json({ error: 'Scan failed, try again in a moment.', detail: String(e?.message ?? e) }, 502)
  }
}

export function json(body, status = 200, maxAge = 0) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': maxAge ? `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 5}` : 'no-store',
    },
  })
}
