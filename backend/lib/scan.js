import { cg, cgMaybe, cgPlan } from './cg.js'
import { buildVerdict } from './verdict.js'

const RPC = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com'
const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'

export async function getMintAccount(mint) {
  try {
    const res = await fetch(RPC, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [mint, { encoding: 'jsonParsed' }] }),
    })
    const v = (await res.json())?.result?.value
    const parsed = v?.data?.parsed
    if (!parsed || parsed.type !== 'mint') return null
    return { program: v.owner === TOKEN_2022 ? 'spl-token-2022' : 'spl-token', info: parsed.info }
  } catch {
    return null
  }
}

const n = (v) => (v === null || v === undefined ? null : Number(v))

export async function scanToken(mint, { chart: withChart = true } = {}) {
  const [tok, info, acct] = await Promise.all([
    cgMaybe(`/onchain/networks/solana/tokens/${mint}?include=top_pools`, 60),
    cgMaybe(`/onchain/networks/solana/tokens/${mint}/info`, 300),
    getMintAccount(mint),
  ])
  if (!tok?.data && !acct) return null

  const t = tok?.data?.attributes ?? null
  const i = info?.data?.attributes ?? null
  const pools = (tok?.included ?? []).filter((x) => x.type === 'pool')
  const poolAttrs = pools.map((p) => ({ ...p.attributes, dex: p.relationships?.dex?.data?.id ?? null }))

  // Hourly candles of the main pool, priced in this token.
  let chart = []
  if (withChart && pools[0]) {
    const o = await cgMaybe(`/onchain/networks/solana/pools/${pools[0].attributes.address}/ohlcv/hour?aggregate=1&limit=72&token=${mint}`, 300).catch(() => null)
    chart = (o?.data?.attributes?.ohlcv_list ?? []).map(([ts, , , , close]) => [ts * 1000, close]).sort((a, b) => a[0] - b[0])
  }

  const verdict = buildVerdict({ token: t, info: i, pools: poolAttrs, mint: acct })
  const main = poolAttrs[0]

  return {
    mint,
    name: t?.name ?? i?.name ?? acct?.info?.extensions?.find((e) => e.extension === 'tokenMetadata')?.state?.name ?? 'Unknown token',
    symbol: t?.symbol ?? i?.symbol ?? '',
    decimals: n(t?.decimals ?? acct?.info?.decimals),
    image: i?.image?.large ?? t?.image_url ?? null,
    program: acct?.program ?? null,
    coingeckoId: i?.coingecko_coin_id ?? null,
    priceUsd: n(t?.price_usd),
    change24h: n(main?.price_change_percentage?.h24),
    marketCapUsd: n(t?.market_cap_usd),
    fdvUsd: n(t?.fdv_usd),
    volume24hUsd: n(t?.volume_usd?.h24),
    liquidityUsd: verdict.liquidityUsd,
    ageHours: verdict.ageHours,
    holders: i?.holders
      ? { count: n(i.holders.count), top10: n(i.holders.distribution_percentage?.top_10), rest: n(i.holders.distribution_percentage?.rest) }
      : null,
    gtScore: n(i?.gt_score),
    links: {
      website: i?.websites?.[0] ?? null,
      twitter: i?.twitter_handle ? `https://x.com/${i.twitter_handle}` : null,
      telegram: i?.telegram_handle ? `https://t.me/${i.telegram_handle}` : null,
      coingecko: i?.coingecko_coin_id ? `https://www.coingecko.com/en/coins/${i.coingecko_coin_id}` : null,
      geckoterminal: `https://www.geckoterminal.com/solana/tokens/${mint}`,
    },
    pools: poolAttrs.slice(0, 5).map((p) => ({
      address: p.address,
      name: p.name,
      dex: p.dex,
      liquidityUsd: n(p.reserve_in_usd),
      volume24hUsd: n(p.volume_usd?.h24),
      createdAt: p.pool_created_at,
      buys24h: p.transactions?.h24?.buys ?? null,
      sells24h: p.transactions?.h24?.sells ?? null,
    })),
    chart,
    verdict: { level: verdict.level, score: verdict.score, headline: verdict.headline, checks: verdict.checks, issuer: verdict.issuer },
    source: { provider: 'CoinGecko', plan: cgPlan(), at: new Date().toISOString() },
  }
}

/** Trending and new Solana pools, one row per token, with a quick first-glance flag. */
export async function getFeed() {
  const [trend, fresh] = await Promise.all([
    cg('/onchain/networks/solana/trending_pools?include=base_token&duration=24h', 120).catch(() => null),
    cg('/onchain/networks/solana/new_pools?include=base_token', 120).catch(() => null),
  ])
  const map = (res) => {
    const tokens = new Map((res?.included ?? []).filter((x) => x.type === 'token').map((x) => [x.id, x.attributes]))
    const seen = new Set()
    const rows = []
    for (const p of res?.data ?? []) {
      const id = p.relationships?.base_token?.data?.id
      const tk = tokens.get(id)
      const mint = id?.replace(/^solana_/, '')
      if (!mint || seen.has(mint)) continue
      seen.add(mint)
      const a = p.attributes
      const liq = n(a.reserve_in_usd)
      const ageH = a.pool_created_at ? (Date.now() - Date.parse(a.pool_created_at)) / 3_600_000 : null
      const buys = a.transactions?.h24?.buys ?? 0
      const sells = a.transactions?.h24?.sells ?? 0
      const flags = []
      if (liq !== null && liq < 50_000) flags.push('thin liquidity')
      if (ageH !== null && ageH < 24) flags.push('< 1 day old')
      if (buys >= 20 && sells === 0) flags.push('no sells')
      rows.push({
        mint,
        name: tk?.name ?? a.name,
        symbol: tk?.symbol ?? '',
        image: tk?.image_url && tk.image_url !== 'missing.png' ? tk.image_url : null,
        priceUsd: n(a.base_token_price_usd),
        change24h: n(a.price_change_percentage?.h24),
        liquidityUsd: liq,
        volume24hUsd: n(a.volume_usd?.h24),
        ageHours: ageH,
        flags,
      })
    }
    return rows
  }
  return { trending: map(trend).slice(0, 15), fresh: map(fresh).slice(0, 15), source: { provider: 'CoinGecko', plan: cgPlan(), at: new Date().toISOString() } }
}

const PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', TOKEN_2022]

export async function rpc(method, params) {
  const res = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
  const body = await res.json()
  if (body.error) throw new Error(body.error.message ?? 'RPC error')
  return body.result
}

/** Every token a wallet holds, each with its verdict. Largest balances (in USD when known) first. */
export async function scanWallet(owner, limit = 12) {
  const lists = await Promise.all(PROGRAMS.map((programId) => rpc('getTokenAccountsByOwner', [owner, { programId }, { encoding: 'jsonParsed' }])))
  const amounts = new Map()
  for (const acc of lists.flatMap((l) => l?.value ?? [])) {
    const info = acc.account?.data?.parsed?.info
    const ui = Number(info?.tokenAmount?.uiAmount ?? 0)
    if (info?.mint && ui > 0) amounts.set(info.mint, (amounts.get(info.mint) ?? 0) + ui)
  }
  const mints = [...amounts.keys()].slice(0, 60)
  if (!mints.length) return { owner, tokens: [], total: 0 }
  // One call prices them all, so the scan budget goes to what the wallet is actually worth.
  const priced = await cgMaybe(`/onchain/networks/solana/tokens/multi/${mints.slice(0, 30).join(',')}`, 60).catch(() => null)
  const price = new Map((priced?.data ?? []).map((t) => [t.attributes.address, n(t.attributes.price_usd)]))
  const ranked = mints
    .map((m) => ({ mint: m, amount: amounts.get(m), valueUsd: price.get(m) != null ? price.get(m) * amounts.get(m) : null }))
    .sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1) || b.amount - a.amount)
    .slice(0, limit)
  const reports = await Promise.all(ranked.map((r) => scanToken(r.mint, { chart: false }).catch(() => null)))
  const tokens = ranked.map((r, i) => {
    const rep = reports[i]
    return {
      ...r,
      name: rep?.name ?? 'Unknown token',
      symbol: rep?.symbol ?? '',
      image: rep?.image ?? null,
      level: rep?.verdict.level ?? null,
      score: rep?.verdict.score ?? null,
      topFlag: rep?.verdict.checks.find((c) => c.level === 'critical' || c.level === 'warn')?.title ?? null,
    }
  })
  return { owner, tokens, total: amounts.size, source: { provider: 'CoinGecko', plan: cgPlan(), at: new Date().toISOString() } }
}
