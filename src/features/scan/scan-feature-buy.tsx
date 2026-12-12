import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { address, getBase58Decoder } from '@solana/kit'
import * as WebBrowser from 'expo-web-browser'
import { useState } from 'react'
import { ActivityIndicator, Pressable, Switch, Text, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { API_URL, type ScanReport } from '@/features/scan/data-access/api'
import { buildSwap, checkQuote, checkSwapTx, getQuote, type Side } from '@/features/scan/data-access/jupiter'
import { formatError } from '@/features/wallet/util/format-error'

const AMOUNTS = [0.05, 0.1, 0.25, 0.5]
const SHARES = [25, 50, 100]

type Step =
  | { state: 'idle' }
  | { state: 'busy'; label: string }
  | { state: 'done'; signature: string }
  | { state: 'error'; message: string }

export function ScanFeatureBuy({ report }: { report: ScanReport }) {
  const wallet = useMobileWallet()
  const queryClient = useQueryClient()
  const { client, cluster } = useAppCluster()
  const [side, setSide] = useState<Side>('buy')
  const [sol, setSol] = useState(0.05)
  const [share, setShare] = useState(100)
  const [ack, setAck] = useState(false)
  const [announce, setAnnounce] = useState(true)
  const [step, setStep] = useState<Step>({ state: 'idle' })
  const lamports = Math.round(sol * 1e9)
  const danger = report.verdict.level === 'danger'
  const onMainnet = cluster.id === 'solana:mainnet'
  const owner = wallet.account ? String(wallet.account.address) : null

  // What the connected wallet holds of this token, summed over its accounts (SPL and Token-2022).
  const holding = useQuery({
    enabled: onMainnet && !!owner,
    queryFn: async () => {
      const { value } = await client.rpc
        .getTokenAccountsByOwner(
          address(owner!),
          { mint: address(report.mint) },
          { commitment: 'confirmed', encoding: 'jsonParsed' },
        )
        .send()
      let raw = 0n
      let decimals = report.decimals ?? 0
      for (const a of value) {
        const amt = (a.account.data as { parsed?: { info?: { tokenAmount?: { amount: string; decimals: number } } } })
          .parsed?.info?.tokenAmount
        if (amt) {
          raw += BigInt(amt.amount)
          decimals = amt.decimals
        }
      }
      return { decimals, raw }
    },
    queryKey: ['holding', owner, report.mint],
  })
  const held = holding.data?.raw ?? 0n
  const sellRaw = share === 100 ? held : (held * BigInt(share)) / 100n
  const amountIn: bigint = side === 'buy' ? BigInt(lamports) : sellRaw

  const quote = useQuery({
    enabled: onMainnet && amountIn > 0n,
    queryFn: () => getQuote(side, report.mint, amountIn),
    queryKey: ['quote', side, report.mint, String(amountIn)],
    refetchInterval: 20_000,
    retry: false,
  })
  const impact = quote.data ? Number(quote.data.priceImpactPct) * 100 : null
  const out =
    quote.data == null
      ? null
      : side === 'buy'
        ? report.decimals != null
          ? Number(quote.data.outAmount) / 10 ** report.decimals
          : null
        : Number(quote.data.outAmount) / 1e9
  const route = quote.data?.routePlan
    ?.map((r) => r.swapInfo?.label)
    .filter(Boolean)
    .join(' → ')
  const heldUi = holding.data ? Number(held) / 10 ** holding.data.decimals : 0
  const sym = report.symbol || 'it'

  function pick(next: Side) {
    setSide(next)
    setStep({ state: 'idle' })
  }

  async function swap() {
    try {
      const account = wallet.account ?? (await wallet.connect())
      const me = String(account.address)
      if (side === 'sell' && amountIn <= 0n) throw new Error(`You don't hold any ${sym} in this wallet.`)
      setStep({ label: 'Getting a fresh route…', state: 'busy' })
      const q = await getQuote(side, report.mint, amountIn)
      checkQuote(q, side, report.mint, amountIn)
      setStep({ label: 'Checking the transaction…', state: 'busy' })
      const tx = await buildSwap(q, me)
      checkSwapTx(tx, me)
      const { value: balance } = await client.rpc.getBalance(account.address, { commitment: 'confirmed' }).send()
      const needLamports = (side === 'buy' ? lamports : 0) + 5_000_000
      if (Number(balance) < needLamports)
        throw new Error(
          `Not enough SOL: you need about ${(needLamports / 1e9).toFixed(3)} SOL${side === 'sell' ? ' for the fees' : ''}.`,
        )
      const { context } = await client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
      setStep({ label: 'Approve in your wallet…', state: 'busy' })
      const sig = await wallet.signAndSendTransaction(tx, context.slot)
      const signature = typeof sig === 'string' ? sig : getBase58Decoder().decode(sig as Uint8Array)
      setStep({ label: 'Confirming on Solana…', state: 'busy' })
      for (let i = 0; i < 30; i++) {
        const { value } = await client.rpc.getSignatureStatuses([signature as never]).send()
        const s = value[0]
        if (s?.err)
          throw new Error(
            `The swap failed on-chain (price moved or slippage). Nothing was ${side === 'buy' ? 'bought' : 'sold'}.`,
          )
        if (s?.confirmationStatus === 'confirmed' || s?.confirmationStatus === 'finalized') break
        await new Promise((r) => setTimeout(r, 1000))
      }
      setStep({ signature, state: 'done' })
      void queryClient.invalidateQueries({ queryKey: ['holding'] })
      // Anonymous: the server checks the buy on-chain and posts no wallet and no amount.
      if (announce && (side === 'sell' || !danger)) {
        void fetch(`${API_URL}/api/trade`, {
          body: JSON.stringify({ mint: report.mint, side, signature }),
          headers: { 'content-type': 'application/json' },
          method: 'POST',
        }).catch(() => {})
      }
    } catch (e) {
      setStep({ message: formatError(e), state: 'error' })
    }
  }

  return (
    <View className="gap-3 rounded-2xl border border-neutral-300 p-4 dark:border-neutral-700">
      <View className="flex-row items-center justify-between">
        <Text className="text-xl font-bold text-black dark:text-white">
          {side === 'buy' ? `Buy ${sym} with SOL` : `Sell ${sym} for SOL`}
        </Text>
        <View className="flex-row rounded-xl bg-neutral-100 p-1 dark:bg-neutral-900">
          {(['buy', 'sell'] as const).map((k) => (
            <Pressable
              accessibilityRole="button"
              className={`rounded-lg px-3 py-1 ${side === k ? 'bg-[#208AEF]' : ''}`}
              key={k}
              onPress={() => pick(k)}
            >
              <Text className={side === k ? 'font-bold text-white' : 'text-black dark:text-white'}>
                {k === 'buy' ? 'Buy' : 'Sell'}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      {owner && holding.data && held > 0n ? (
        <Text className="text-sm text-neutral-500">
          You hold {heldUi.toLocaleString('en-US', { maximumSignificantDigits: 6 })} {sym}
        </Text>
      ) : null}
      {!onMainnet ? (
        <Text className="text-sm text-neutral-500">
          Switch the network to Mainnet in Settings to buy. Scans always read mainnet.
        </Text>
      ) : (
        <>
          {side === 'sell' && !owner ? (
            <Text className="text-sm text-neutral-500">Connect your wallet to see how much {sym} you hold.</Text>
          ) : null}
          {side === 'sell' && owner && holding.data && held === 0n ? (
            <Text className="text-sm text-neutral-500">This wallet holds no {sym}.</Text>
          ) : null}
          {side === 'sell' && held > 0n ? (
            <View className="flex-row gap-2">
              {SHARES.map((p) => (
                <Pressable
                  className={`flex-1 items-center rounded-xl py-2 ${p === share ? 'bg-[#208AEF]' : 'bg-neutral-100 dark:bg-neutral-900'}`}
                  key={p}
                  onPress={() => setShare(p)}
                >
                  <Text className={p === share ? 'font-bold text-white' : 'text-black dark:text-white'}>
                    {p === 100 ? 'All' : `${p} %`}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {side === 'buy' ? (
            <View className="flex-row gap-2">
              {AMOUNTS.map((a) => (
                <Pressable
                  className={`flex-1 items-center rounded-xl py-2 ${a === sol ? 'bg-[#208AEF]' : 'bg-neutral-100 dark:bg-neutral-900'}`}
                  key={a}
                  onPress={() => setSol(a)}
                >
                  <Text className={a === sol ? 'font-bold text-white' : 'text-black dark:text-white'}>{a} SOL</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {quote.isLoading ? <ActivityIndicator /> : null}
          {quote.error ? <Text className="text-sm text-red-500">{(quote.error as Error).message}</Text> : null}
          {quote.data ? (
            <View className="gap-0.5">
              <Text className="text-black dark:text-white">
                You get about{' '}
                <Text className="font-bold">
                  {out != null ? out.toLocaleString('en-US', { maximumSignificantDigits: 6 }) : '–'}
                </Text>{' '}
                {side === 'buy' ? report.symbol : 'SOL'}
              </Text>
              <Text className="text-sm" style={{ color: impact != null && impact > 3 ? '#EF4444' : '#737373' }}>
                Price impact {impact != null ? impact.toFixed(2) : '–'} % · slippage max 1 % · via {route || 'Jupiter'}
              </Text>
              {impact != null && impact > 3 ? (
                <Text className="text-sm text-red-500">
                  Over 3 % impact: the pool is too thin for this size, and selling will hurt as much.
                </Text>
              ) : null}
            </View>
          ) : null}
          <Text className="text-xs leading-snug text-neutral-500">
            {side === 'buy'
              ? 'Before your wallet opens, Preflight checks that the swap spends exactly this SOL, buys this token, is paid by you alone and only calls Jupiter and token programs.'
              : 'Before your wallet opens, Preflight checks that the swap sells exactly this amount of this token, pays you in SOL, is paid by you alone and only calls Jupiter and token programs.'}
          </Text>
          {side === 'sell' || !danger ? (
            <View className="flex-row items-center gap-3">
              <Switch onValueChange={setAnnounce} value={announce} />
              <Text className="flex-1 text-sm text-neutral-500">
                Tell the Preflight group someone {side === 'buy' ? 'bought' : 'sold'} it (anonymous: no wallet, no
                amount)
              </Text>
            </View>
          ) : null}
          {danger && side === 'buy' ? (
            <View className="flex-row items-center gap-3 rounded-xl bg-red-500/10 p-3">
              <Switch onValueChange={setAck} value={ack} />
              <Text className="flex-1 text-sm text-red-500">
                I read the red flags and accept I may lose everything I put in.
              </Text>
            </View>
          ) : null}
          {side === 'sell' && !owner ? (
            <Pressable
              accessibilityRole="button"
              className="items-center rounded-xl bg-[#208AEF] py-3.5"
              onPress={() => void wallet.connect().catch(() => {})}
            >
              <Text className="text-base font-bold text-white">Connect wallet</Text>
            </Pressable>
          ) : side === 'sell' ? (
            <Pressable
              accessibilityRole="button"
              className={`items-center rounded-xl py-3.5 ${held > 0n && quote.data ? 'bg-[#208AEF]' : 'bg-neutral-400'}`}
              disabled={held === 0n || step.state === 'busy' || !quote.data}
              onPress={() => void swap()}
            >
              <Text className="text-base font-bold text-white">
                {step.state === 'busy'
                  ? step.label
                  : share === 100
                    ? `Sell all my ${sym}`
                    : `Sell ${share} % of my ${sym}`}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              className={`items-center rounded-xl py-3.5 ${danger && !ack ? 'bg-neutral-400' : danger ? 'bg-red-500' : 'bg-[#208AEF]'}`}
              disabled={(danger && !ack) || step.state === 'busy' || !quote.data}
              onPress={() => void swap()}
            >
              <Text className="text-base font-bold text-white">
                {step.state === 'busy' ? step.label : wallet.account ? `Buy for ${sol} SOL` : `Connect wallet and buy`}
              </Text>
            </Pressable>
          )}
        </>
      )}
      {step.state === 'error' ? <Text className="text-sm text-red-500">{step.message}</Text> : null}
      {step.state === 'done' ? (
        <Pressable onPress={() => void WebBrowser.openBrowserAsync(`https://solscan.io/tx/${step.signature}`)}>
          <Text className="text-sm font-semibold text-[#10B981]">
            {side === 'buy' ? 'Bought' : 'Sold'}. View the transaction on Solscan ↗
          </Text>
        </Pressable>
      ) : null}
    </View>
  )
}
