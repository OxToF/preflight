import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseShared } from './resolve.js'

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

test('raw mint and text around it', () => {
  assert.deepEqual(parseShared(BONK), { kind: 'address', address: BONK })
  assert.deepEqual(parseShared(`ape this 🚀 ${BONK} now`), { kind: 'address', address: BONK })
})
test('links', () => {
  assert.deepEqual(parseShared(`https://pump.fun/coin/${BONK}`), { kind: 'address', address: BONK })
  assert.deepEqual(parseShared(`https://dexscreener.com/solana/${BONK}?ref=x`), { kind: 'address', address: BONK })
  assert.deepEqual(parseShared(`https://www.geckoterminal.com/solana/pools/${BONK}`), {
    kind: 'address',
    address: BONK,
  })
  assert.deepEqual(parseShared(`https://jup.ag/swap/SOL-${BONK}`), { kind: 'address', address: BONK })
  assert.deepEqual(parseShared(`https://jup.ag/swap?sell=${USDC}&buy=${BONK}`), { kind: 'address', address: BONK })
  assert.deepEqual(parseShared('https://www.coingecko.com/en/coins/bonk'), { kind: 'coin', id: 'bonk' })
})
test('quote tokens are skipped, tickers searched', () => {
  assert.deepEqual(parseShared(`${USDC} ${BONK}`), { kind: 'address', address: BONK })
  assert.deepEqual(parseShared('gm, $WIF is sending'), { kind: 'search', query: 'WIF' })
  assert.deepEqual(parseShared('bonk'), { kind: 'search', query: 'bonk' })
  assert.equal(parseShared(''), null)
})

test('DEX Screener lowercases its links: keep the id for a lookup instead of trusting it as an address', () => {
  assert.deepEqual(parseShared('https://dexscreener.com/solana/28jr6yjiwtdfxleqnqygznccyhroucacvqxat5ghpump'), {
    kind: 'dexscreener',
    id: '28jr6yjiwtdfxleqnqygznccyhroucacvqxat5ghpump',
  })
  assert.deepEqual(
    parseShared('look https://dexscreener.com/solana/HMoyJMzdktB7vY3HSptRQDEKMNHnFCHgs3UmEXA3Hb4z?maker=1'),
    {
      kind: 'address',
      address: 'HMoyJMzdktB7vY3HSptRQDEKMNHnFCHgs3UmEXA3Hb4z',
    },
  )
})
