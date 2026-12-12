// Reads a confirmed swap from the chain: did its signer really buy this token? Pure, so it is unit-tested.
export const JUPITER = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4'

const key = (k) => (typeof k === 'string' ? k : k?.pubkey)

/**
 * tx: getTransaction(..., { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }) result.
 * Returns { ok: true, signer } when the signer's balance of `mint` went up (buy) or down (sell) in a successful
 * Jupiter swap no older than maxAgeSec; otherwise { ok: false, reason }.
 */
export function readBuy(tx, mint, opts) {
  return readTrade(tx, mint, 'buy', opts)
}

export function readTrade(tx, mint, side, { now = Date.now(), maxAgeSec = 15 * 60 } = {}) {
  if (!tx) return { ok: false, reason: 'not found' }
  if (tx.meta?.err) return { ok: false, reason: 'failed on-chain' }
  if (tx.blockTime && now / 1000 - tx.blockTime > maxAgeSec) return { ok: false, reason: 'too old' }
  const keys = tx.transaction?.message?.accountKeys ?? []
  const signer = key(keys[0])
  if (!signer) return { ok: false, reason: 'no signer' }
  const loaded = [
    ...keys.map(key),
    ...(tx.meta?.loadedAddresses?.writable ?? []),
    ...(tx.meta?.loadedAddresses?.readonly ?? []),
  ]
  if (!loaded.includes(JUPITER)) return { ok: false, reason: 'not a Jupiter swap' }
  const sum = (list) =>
    (list ?? [])
      .filter((b) => b.mint === mint && b.owner === signer)
      .reduce((s, b) => s + BigInt(b.uiTokenAmount?.amount ?? '0'), 0n)
  const delta = sum(tx.meta?.postTokenBalances) - sum(tx.meta?.preTokenBalances)
  if (side === 'sell' ? delta >= 0n : delta <= 0n) return { ok: false, reason: `no ${side} of this token` }
  return { ok: true, signer }
}
