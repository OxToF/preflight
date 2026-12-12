import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JUPITER, readBuy, readTrade } from './trade.js'

const ME = 'Me11111111111111111111111111111111111111111'
const MINT = 'Mint1111111111111111111111111111111111111111'
const bal = (amount, owner = ME, mint = MINT) => ({ mint, owner, uiTokenAmount: { amount: String(amount) } })
const tx = (over = {}) => ({
  blockTime: 1000,
  meta: {
    err: null,
    preTokenBalances: [bal(0)],
    postTokenBalances: [bal(500)],
    loadedAddresses: { writable: [], readonly: [] },
    ...over.meta,
  },
  transaction: { message: { accountKeys: [{ pubkey: ME, signer: true }, { pubkey: JUPITER }] } },
  ...over.tx,
})
const at = { now: 1000_000 + 60_000 }

test('a fresh Jupiter buy by the signer counts', () => {
  assert.deepEqual(readBuy(tx(), MINT, at), { ok: true, signer: ME })
})
test('sells, failures, other tokens, other owners, old or non-Jupiter swaps do not', () => {
  assert.equal(
    readBuy(tx({ meta: { preTokenBalances: [bal(500)], postTokenBalances: [bal(0)] } }), MINT, at).reason,
    'no buy of this token',
  )
  assert.equal(readBuy(tx({ meta: { err: { InstructionError: [0, 'x'] } } }), MINT, at).reason, 'failed on-chain')
  assert.equal(readBuy(tx(), 'Other111111111111111111111111111111111111111', at).reason, 'no buy of this token')
  assert.equal(
    readBuy(
      tx({
        meta: { preTokenBalances: [], postTokenBalances: [bal(500, 'Someone1111111111111111111111111111111111111')] },
      }),
      MINT,
      at,
    ).reason,
    'no buy of this token',
  )
  assert.equal(readBuy(tx(), MINT, { now: 1000_000 + 3600_000 }).reason, 'too old')
  assert.equal(
    readBuy(tx({ tx: { transaction: { message: { accountKeys: [{ pubkey: ME }] } } } }), MINT, at).reason,
    'not a Jupiter swap',
  )
})
test('Jupiter loaded from a lookup table still counts', () => {
  const t = tx({
    tx: { transaction: { message: { accountKeys: [{ pubkey: ME }] } } },
    meta: { loadedAddresses: { writable: [], readonly: [JUPITER] } },
  })
  assert.equal(readBuy(t, MINT, at).ok, true)
})

test('a sell is read as a sell, never as a buy', () => {
  const sell = tx({ meta: { preTokenBalances: [bal(500)], postTokenBalances: [bal(0)] } })
  assert.deepEqual(readTrade(sell, MINT, 'sell', at), { ok: true, signer: ME })
  assert.equal(readTrade(tx(), MINT, 'sell', at).reason, 'no sell of this token')
})
