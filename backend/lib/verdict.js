// Turns CoinGecko on-chain data and the mint account into a plain-language verdict.
// Pure function, no I/O, unit-tested in verdict.test.mjs.
//
// Each check is { id, level: 'critical' | 'warn' | 'good' | 'info', title, detail }.
// Risk score 0-100: +40 per critical, +12 per warn, -5 per good, clamped.
// Verdict: any critical -> 'danger'; else score >= 25 or two warnings -> 'caution'; else 'clear'.

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v))

export function hoursSince(iso, now = Date.now()) {
  if (!iso) return null
  const t = Date.parse(iso)
  return Number.isFinite(t) ? (now - t) / 3_600_000 : null
}

function fmtUsd(v) {
  if (v === null || !Number.isFinite(v)) return 'unknown'
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`
  return `$${v.toFixed(0)}`
}

function fmtAge(h) {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} minutes`
  if (h < 48) return `${Math.round(h)} hours`
  return `${Math.round(h / 24)} days`
}

/**
 * @param {object} a
 * @param {object|null} a.token   attributes of /onchain/networks/solana/tokens/{mint}
 * @param {object|null} a.info    attributes of /onchain/networks/solana/tokens/{mint}/info
 * @param {object[]}    a.pools   attributes of the token's top pools
 * @param {object|null} a.mint    jsonParsed mint account: { program: 'spl-token' | 'spl-token-2022', info }
 * @param {number}      [a.now]
 */
export function buildVerdict({ token, info, pools = [], mint, now = Date.now() }) {
  const checks = []
  const add = (id, level, title, detail) => checks.push({ id, level, title, detail })

  const liquidity = num(token?.total_reserve_in_usd)
  const listed = !!info?.coingecko_coin_id
  const verified = info?.gt_verified === true
  // Large, listed assets (stablecoins, tokenized stocks, LSTs) keep issuer controls on purpose.
  // We still show those controls, as a warning instead of a red flag.
  const issuer = listed && verified && (liquidity ?? 0) >= 500_000

  // --- Authorities: from the chain first, CoinGecko's flags as a fallback.
  const mi = mint?.info
  const canMint = mi ? !!mi.mintAuthority : info?.mint_authority === 'yes' ? true : info?.mint_authority === 'no' ? false : null
  const canFreeze = mi ? !!mi.freezeAuthority : info?.freeze_authority === 'yes' ? true : info?.freeze_authority === 'no' ? false : null

  if (canMint === true)
    add('mint_authority', issuer ? 'warn' : 'critical', 'The creator can print more tokens',
      issuer ? 'A mint authority is still set. Normal for an issued asset, but it means supply is not fixed.'
        : 'A mint authority is still set: new tokens can be created at any time and dilute yours to nothing.')
  if (canFreeze === true)
    add('freeze_authority', issuer ? 'warn' : 'critical', 'Your tokens can be frozen',
      issuer ? 'A freeze authority is set. Common for stablecoins and tokenized stocks.'
        : 'A freeze authority is set: someone can lock your tokens so you cannot sell them.')
  if (issuer && (canMint || canFreeze))
    add('issuer', 'info', 'Issued asset', 'A listed, verified token with deep liquidity: its issuer keeps control on purpose (stablecoin, tokenized stock, LST). You trust the issuer, not the code.')
  if (canMint === false && canFreeze === false) add('authorities', 'good', 'Supply fixed, no freeze', 'Mint and freeze authorities are renounced.')

  // --- Token-2022 extensions, read from the mint account.
  for (const ext of mi?.extensions ?? []) {
    const s = ext.state ?? {}
    switch (ext.extension) {
      case 'permanentDelegate':
        if (s.delegate)
          add('permanent_delegate', issuer ? 'warn' : 'critical', 'Someone can move tokens out of your wallet',
            'Token-2022 permanent delegate: one address can transfer or burn anyone\'s balance without asking.')
        break
      case 'transferFeeConfig': {
        const bps = Math.max(num(s.newerTransferFee?.transferFeeBasisPoints) ?? 0, num(s.olderTransferFee?.transferFeeBasisPoints) ?? 0)
        if (bps > 0)
          add('transfer_fee', bps >= 1000 ? 'critical' : 'warn', `${(bps / 100).toFixed(2)} % fee on every transfer`,
            'Token-2022 transfer fee: each buy, sell or transfer loses this share.')
        else if (s.transferFeeConfigAuthority)
          add('transfer_fee_switch', 'warn', 'A transfer fee can be switched on', 'The fee is 0 today, but an authority can raise it.')
        break
      }
      case 'transferHook':
        if (s.programId)
          add('transfer_hook', 'critical', 'Every transfer runs someone else\'s program',
            `Token-2022 transfer hook (${s.programId.slice(0, 4)}…): that program can block sells.`)
        break
      case 'nonTransferable':
        add('non_transferable', 'critical', 'This token cannot be transferred', 'Token-2022 non-transferable: you could not sell it.')
        break
      case 'defaultAccountState':
        if (s.accountState === 'frozen')
          add('default_frozen', 'critical', 'New holders start frozen', 'Token-2022 default account state is frozen until the issuer thaws you.')
        break
      case 'pausableConfig':
        add('pausable', issuer ? 'warn' : 'critical', s.paused ? 'Transfers are paused right now' : 'Transfers can be paused',
          'Token-2022 pausable: an authority can stop all transfers.')
        break
      default:
    }
  }

  // --- Honeypot and trading activity.
  if (info?.is_honeypot === 'yes') add('honeypot', 'critical', 'Flagged as a honeypot', 'CoinGecko flags this token as one you can buy but not sell.')
  const main = pools[0]
  const tx24 = main?.transactions?.h24
  if (tx24 && tx24.buys >= 20 && tx24.sells === 0)
    add('no_sells', 'critical', 'Nobody has sold in 24 hours', `${tx24.buys} buys and 0 sells on the main pool: a classic sign that selling is blocked.`)

  // --- Liquidity.
  if (liquidity !== null) {
    if (liquidity < 5_000) add('liquidity', 'critical', 'Almost no liquidity', `${fmtUsd(liquidity)} in pools: even a small sell would crash the price.`)
    else if (liquidity < 50_000) add('liquidity', 'warn', 'Thin liquidity', `${fmtUsd(liquidity)} in pools: big price impact when you sell.`)
    else if (liquidity >= 1_000_000) add('liquidity', 'good', 'Deep liquidity', `${fmtUsd(liquidity)} in pools.`)
  }

  // --- Age, from the oldest of the top pools.
  const ages = pools.map((p) => hoursSince(p.pool_created_at, now)).filter((h) => h !== null)
  const age = ages.length ? Math.max(...ages) : null
  if (age !== null) {
    if (age < 24) add('age', 'warn', 'Brand new', `Trading started ${fmtAge(age)} ago. Most rugs happen in the first day.`)
    else if (age < 72) add('age', 'warn', 'Very young', `Trading started ${fmtAge(age)} ago.`)
    else if (age >= 24 * 30) add('age', 'good', 'Has a track record', `Trading for ${fmtAge(age)}.`)
  }

  // --- Holders.
  const top10 = num(info?.holders?.distribution_percentage?.top_10)
  if (top10 !== null) {
    if (top10 >= 80) add('top10', 'critical', `Top 10 wallets hold ${top10.toFixed(0)} %`, 'A handful of wallets can dump on everyone else (pools included).')
    else if (top10 >= 50) add('top10', 'warn', `Top 10 wallets hold ${top10.toFixed(0)} %`, 'Supply is concentrated (pools included).')
  }
  const dev = num(info?.developer_holding_percentage)
  if (dev !== null) {
    if (dev >= 20) add('dev', 'critical', `Developer holds ${dev.toFixed(1)} %`, 'The creator can sell a large share at any time.')
    else if (dev >= 5) add('dev', 'warn', `Developer holds ${dev.toFixed(1)} %`, 'The creator still holds a sizeable bag.')
  }
  const holders = num(info?.holders?.count)
  if (holders !== null && holders >= 10_000) add('holders', 'good', `${Math.round(holders).toLocaleString('en-US')} holders`, 'Widely held.')
  else if (holders !== null && holders < 100) add('holders', 'warn', `Only ${Math.round(holders)} holders`, 'Very few people hold it.')

  // --- Price action on the main pool.
  const ch24 = num(main?.price_change_percentage?.h24)
  if (ch24 !== null && ch24 >= 300) add('pump', 'warn', `Up ${ch24.toFixed(0)} % in 24 hours`, 'Buying after a vertical pump is how most people get exited on.')
  if (ch24 !== null && ch24 <= -70) add('dump', 'warn', `Down ${Math.abs(ch24).toFixed(0)} % in 24 hours`, 'Something happened. Check before you catch it.')

  // --- Reputation.
  const gt = num(info?.gt_score)
  if (gt !== null && gt < 30) add('gt_score', 'warn', `Low trust score (${gt.toFixed(0)}/100)`, 'GeckoTerminal score from pool, transactions, creation, info and holders.')
  if (listed) add('listed', 'good', 'Listed on CoinGecko', 'It has a CoinGecko coin page.')
  if (verified) add('verified', 'good', 'Verified token info', 'Its project info is verified on GeckoTerminal.')
  const hasSocials = (info?.websites?.length ?? 0) > 0 || !!info?.twitter_handle || !!info?.telegram_handle
  if (info && !hasSocials) add('socials', 'warn', 'No website or socials', 'Nothing links this token to a real project.')

  const weight = { critical: 40, warn: 12, good: -5, info: 0 }
  const score = Math.max(0, Math.min(100, checks.reduce((s, c) => s + weight[c.level], 0)))
  const warns = checks.filter((c) => c.level === 'warn').length
  const level = checks.some((c) => c.level === 'critical') ? 'danger' : score >= 25 || warns >= 2 ? 'caution' : 'clear'
  const order = { critical: 0, warn: 1, good: 2, info: 3 }
  checks.sort((x, y) => order[x.level] - order[y.level])

  const headline = {
    danger: 'High risk: do not ape without reading this',
    caution: 'Be careful: some warning signs',
    clear: 'No red flags found',
  }[level]

  return { level, score, headline, checks, issuer, liquidityUsd: liquidity, ageHours: age }
}
