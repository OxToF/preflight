import {
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  type Transaction,
} from '@solana/kit'

// Jupiter builds the swap; Preflight checks it before the wallet is ever asked to sign.
const JUP = 'https://lite-api.jup.ag/swap/v1'
export const SOL_MINT = 'So11111111111111111111111111111111111111112'

/** The only programs a SOL <-> token swap built by Jupiter may call. */
export const ALLOWED_PROGRAMS = new Set([
  'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4', // Jupiter aggregator v6
  'ComputeBudget111111111111111111111111111111', // priority fee and compute limit
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', // SPL Token
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', // Token-2022
  'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', // associated token accounts
  '11111111111111111111111111111111', // system program (wrapping SOL)
])

export interface JupQuote {
  inputMint: string
  outputMint: string
  inAmount: string
  outAmount: string
  priceImpactPct: string
  slippageBps: number
  swapMode: string
  routePlan: { swapInfo: { label?: string } }[]
  [k: string]: unknown
}

/** A swap in either direction: buy = SOL -> token, sell = token -> SOL. `amount` is in the input's base units. */
export type Side = 'buy' | 'sell'
export const legs = (side: Side, mint: string) =>
  side === 'buy' ? { inputMint: SOL_MINT, outputMint: mint } : { inputMint: mint, outputMint: SOL_MINT }

export async function getQuote(
  side: Side,
  mint: string,
  amount: bigint | number,
  slippageBps = 100,
): Promise<JupQuote> {
  const { inputMint, outputMint } = legs(side, mint)
  const u = `${JUP}/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${String(amount)}&slippageBps=${slippageBps}&restrictIntermediateTokens=true`
  const res = await fetch(u)
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body?.outAmount) {
    if (side === 'sell')
      throw new Error(body?.error ?? 'No route to sell this token on Jupiter. Nobody may be able to buy it from you.')
    throw new Error(body?.error ?? 'No route found for this token on Jupiter.')
  }
  return body as JupQuote
}

/** Throws unless the quote swaps exactly `amount` of the right input into the right output. */
export function checkQuote(q: JupQuote, side: Side, mint: string, amount: bigint | number) {
  const { inputMint, outputMint } = legs(side, mint)
  if (q.inputMint !== inputMint)
    throw new Error(
      side === 'buy'
        ? 'Refused: the route does not spend SOL.'
        : 'Refused: the route sells a different token than this one.',
    )
  if (q.outputMint !== outputMint)
    throw new Error(
      side === 'buy'
        ? 'Refused: the route buys a different token than the one you scanned.'
        : 'Refused: the route does not pay you in SOL.',
    )
  if (String(q.inAmount) !== String(amount)) throw new Error('Refused: the route spends a different amount.')
  if (q.swapMode && q.swapMode !== 'ExactIn') throw new Error('Refused: unexpected swap mode.')
}

export async function buildSwap(quote: JupQuote, owner: string): Promise<Transaction> {
  const res = await fetch(`${JUP}/swap`, {
    body: JSON.stringify({
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: 200_000, priorityLevel: 'high' } },
      quoteResponse: quote,
      userPublicKey: owner,
      wrapAndUnwrapSol: true,
    }),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body?.swapTransaction) throw new Error(body?.error ?? 'Jupiter could not build the swap.')
  const bytes = getBase64Encoder().encode(body.swapTransaction)
  return getTransactionDecoder().decode(bytes)
}

/**
 * Throws unless the transaction is paid and signed by the owner alone and only calls allow-listed
 * programs. Program ids cannot come from address lookup tables, so the static keys cover every instruction.
 */
export function checkSwapTx(tx: Transaction, owner: string) {
  const msg = getCompiledTransactionMessageDecoder().decode(tx.messageBytes)
  if (msg.version === 1) throw new Error('Refused: unexpected transaction format.')
  const keys = msg.staticAccounts as string[]
  if (keys[0] !== owner) throw new Error('Refused: the transaction is not paid by your wallet.')
  if (msg.header.numSignerAccounts !== 1) throw new Error('Refused: the transaction asks for another signer.')
  for (const ix of msg.instructions) {
    const pid = keys[ix.programAddressIndex]
    if (!pid || !ALLOWED_PROGRAMS.has(pid))
      throw new Error(`Refused: the transaction calls an unexpected program (${pid ?? 'unknown'}).`)
  }
  return { programs: [...new Set(msg.instructions.map((ix) => keys[ix.programAddressIndex]))] }
}
