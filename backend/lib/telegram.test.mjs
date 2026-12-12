import { test } from 'node:test'
import assert from 'node:assert/strict'
import { routeMessage, formatReport, defang, fmtUsd } from './telegram.js'

const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'
const group = (text, extra = {}) => ({ text, chat: { type: 'supergroup', id: -1 }, message_id: 1, ...extra })

test('groups: silent on chat, scans addresses and links', () => {
  assert.equal(routeMessage(group('gm frens, wen moon')), null)
  assert.equal(routeMessage(group('$WIF looks good')), null)
  assert.deepEqual(routeMessage(group(`aping ${WIF}`)), { action: 'scan', query: `aping ${WIF}`, explicit: false })
  assert.equal(routeMessage(group(`https://pump.fun/coin/${WIF}`)).action, 'scan')
})

test('commands: /scan, /scan@bot, other bots ignored, reply-to scan', () => {
  assert.deepEqual(routeMessage(group('/scan $WIF')), { action: 'scan', query: '$WIF', explicit: true })
  assert.equal(routeMessage(group('/scan@preflight_scanbot bonk')).query, 'bonk')
  assert.equal(routeMessage(group('/scan@otherbot bonk')), null)
  assert.equal(routeMessage(group('/scan', { reply_to_message: { text: `look ${WIF}` } })).query, `look ${WIF}`)
  assert.deepEqual(routeMessage(group('/start')), { action: 'help' })
  assert.equal(routeMessage(group('/ban someone')), null)
})

test('private chat and mentions scan any text', () => {
  assert.equal(routeMessage({ text: 'bonk', chat: { type: 'private' } }).query, 'bonk')
  assert.equal(routeMessage(group('@preflight_scanbot $POPCAT')).query, '$POPCAT')
})

test('token names cannot become links or mentions', () => {
  assert.equal(defang('claim at evil.com/x @scam'), 'claim at evil․com∕x ＠scam')
  const r = {
    mint: WIF, symbol: '<b>x</b>.io', name: 'n', priceUsd: 1.02e-8, change24h: -99, liquidityUsd: 2, ageHours: 0.3,
    verdict: { level: 'danger', score: 71, headline: 'High risk', checks: [{ level: 'critical', title: 'Almost no liquidity', detail: '$2 in pools' }] },
  }
  const out = formatReport(r)
  assert.match(out, /🔴 <b>DANGER<\/b>/)
  assert.match(out, /&lt;b&gt;x&lt;∕b&gt;․io/)
  assert.match(out, /\$0\.0000000102/)
  assert.match(out, /18 min old/)
  assert.equal(fmtUsd(2400000), '$2.4M')
})

test('groups: a lowercased DEX Screener link triggers a scan', () => {
  const t = 'https://dexscreener.com/solana/28jr6yjiwtdfxleqnqygznccyhroucacvqxat5ghpump'
  assert.equal(routeMessage({ text: t, chat: { type: 'supergroup', id: -1 }, message_id: 1 }).action, 'scan')
})
