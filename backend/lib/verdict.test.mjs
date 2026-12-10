import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildVerdict } from './verdict.js'

const now = Date.parse('2026-12-10T12:00:00Z')
const ago = (h) => new Date(now - h * 3_600_000).toISOString()
const ids = (v) => v.checks.map((c) => `${c.level}:${c.id}`)

test('a fresh rug-shaped token is danger', () => {
  const v = buildVerdict({
    now,
    token: { total_reserve_in_usd: '3000', market_cap_usd: null, fdv_usd: '40000' },
    info: { mint_authority: 'yes', freeze_authority: 'no', holders: { count: 40, distribution_percentage: { top_10: '91' } }, developer_holding_percentage: '25', gt_score: 10, websites: [] },
    pools: [{ pool_created_at: ago(3), transactions: { h24: { buys: 120, sells: 0 } }, price_change_percentage: { h24: '850' } }],
    mint: null,
  })
  assert.equal(v.level, 'danger')
  assert.equal(v.score, 100)
  for (const id of ['critical:mint_authority', 'critical:no_sells', 'critical:liquidity', 'critical:top10', 'critical:dev', 'warn:age', 'warn:pump', 'warn:socials'])
    assert.ok(ids(v).includes(id), id)
  assert.equal(v.checks[0].level, 'critical', 'critical checks come first')
})

test('the chain wins over the CoinGecko flags for authorities', () => {
  const v = buildVerdict({ now, token: { total_reserve_in_usd: '2000000' }, info: { mint_authority: 'yes', freeze_authority: 'yes', twitter_handle: 'x' },
    pools: [{ pool_created_at: ago(24 * 400) }], mint: { program: 'spl-token', info: { mintAuthority: null, freezeAuthority: null } } })
  assert.equal(v.level, 'clear')
  assert.ok(ids(v).includes('good:authorities'))
})

test('Token-2022 traps are caught', () => {
  const v = buildVerdict({ now, token: { total_reserve_in_usd: '200000' }, info: { twitter_handle: 'x' }, pools: [{ pool_created_at: ago(24 * 10) }],
    mint: { program: 'spl-token-2022', info: { mintAuthority: null, freezeAuthority: null, extensions: [
      { extension: 'transferFeeConfig', state: { newerTransferFee: { transferFeeBasisPoints: 2500 }, olderTransferFee: { transferFeeBasisPoints: 0 } } },
      { extension: 'transferHook', state: { programId: 'HooK1111111111111111111111111111111111111111' } },
      { extension: 'permanentDelegate', state: { delegate: 'Dele1111111111111111111111111111111111111111' } },
      { extension: 'defaultAccountState', state: { accountState: 'frozen' } },
    ] } } })
  for (const id of ['critical:transfer_fee', 'critical:transfer_hook', 'critical:permanent_delegate', 'critical:default_frozen']) assert.ok(ids(v).includes(id), id)
})

test('an issued asset (listed, verified, deep) gets warnings, not red flags, for its controls', () => {
  const v = buildVerdict({ now, token: { total_reserve_in_usd: '2000000' }, info: { coingecko_coin_id: 'tesla-xstock', gt_verified: true, twitter_handle: 'x' },
    pools: [{ pool_created_at: ago(24 * 300) }],
    mint: { program: 'spl-token-2022', info: { mintAuthority: 'A', freezeAuthority: 'B', extensions: [{ extension: 'permanentDelegate', state: { delegate: 'C' } }, { extension: 'pausableConfig', state: { paused: false } }] } } })
  assert.equal(v.issuer, true)
  assert.notEqual(v.level, 'danger')
  assert.ok(ids(v).includes('info:issuer'))
  assert.ok(ids(v).includes('warn:permanent_delegate'))
})

test('a zero transfer fee with an authority is only a warning', () => {
  const v = buildVerdict({ now, token: null, info: null, pools: [], mint: { info: { mintAuthority: null, freezeAuthority: null, extensions: [
    { extension: 'transferFeeConfig', state: { transferFeeConfigAuthority: 'A', newerTransferFee: { transferFeeBasisPoints: 0 }, olderTransferFee: { transferFeeBasisPoints: 0 } } }] } } })
  assert.ok(ids(v).includes('warn:transfer_fee_switch'))
})

test('two warnings make caution even when good signs pull the score down', () => {
  const v = buildVerdict({ now, token: { total_reserve_in_usd: '2000000' }, info: { coingecko_coin_id: 'two', gt_verified: true, twitter_handle: 'x', mint_authority: 'no', freeze_authority: 'no' },
    pools: [{ pool_created_at: ago(26), price_change_percentage: { h24: '604' } }], mint: null })
  assert.ok(v.score < 25)
  assert.equal(v.level, 'caution')
})
