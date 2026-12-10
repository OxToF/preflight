import { useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { getBase58Decoder } from '@solana/kit'
import * as WebBrowser from 'expo-web-browser'
import { useState } from 'react'
import { ActivityIndicator, Pressable, Switch, Text, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import type { ScanReport } from '@/features/scan/data-access/api'
import { buildSwap, checkQuote, checkSwapTx, getQuote } from '@/features/scan/data-access/jupiter'
import { formatError } from '@/features/wallet/util/format-error'

const AMOUNTS = [0.05, 0.1, 0.25, 0.5]

type Step = { state: 'idle' } | { state: 'busy'; label: string } | { state: 'done'; signature: string } | { state: 'error'; message: string }

export function ScanFeatureBuy({ report }: { report: ScanReport }) {
  const wallet = useMobileWallet()
  const { client, cluster } = useAppCluster()
  const [sol, setSol] = useState(0.05)
  const [ack, setAck] = useState(false)
  const [step, setStep] = useState<Step>({ state: 'idle' })
  const lamports = Math.round(sol * 1e9)
  const danger = report.verdict.level === 'danger'
  const onMainnet = cluster.id === 'solana:mainnet'

  const quote = useQuery({
    enabled: onMainnet,
    queryFn: () => getQuote(report.mint, lamports),
    queryKey: ['quote', report.mint, lamports],
    refetchInterval: 20_000,
    retry: false,
  })
  const impact = quote.data ? Number(quote.data.priceImpactPct) * 100 : null
  const out = quote.data && report.decimals != null ? Number(quote.data.outAmount) / 10 ** report.decimals : null
  const route = quote.data?.routePlan?.map((r) => r.swapInfo?.label).filter(Boolean).join(' → ')

  async function buy() {
    try {
      const account = wallet.account ?? (await wallet.connect())
      const owner = String(account.address)
      setStep({ label: 'Getting a fresh route…', state: 'busy' })
      const q = await getQuote(report.mint, lamports)
      checkQuote(q, report.mint, lamports)
      setStep({ label: 'Checking the transaction…', state: 'busy' })
      const tx = await buildSwap(q, owner)
      checkSwapTx(tx, owner)
      const { value: balance } = await client.rpc.getBalance(account.address, { commitment: 'confirmed' }).send()
      if (Number(balance) < lamports + 5_000_000) throw new Error(`Not enough SOL: you need about ${(sol + 0.005).toFixed(3)} SOL.`)
      const { context } = await client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
      setStep({ label: 'Approve in your wallet…', state: 'busy' })
      const sig = await wallet.signAndSendTransaction(tx, context.slot)
      const signature = typeof sig === 'string' ? sig : getBase58Decoder().decode(sig as Uint8Array)
      setStep({ label: 'Confirming on Solana…', state: 'busy' })
      for (let i = 0; i < 30; i++) {
        const { value } = await client.rpc.getSignatureStatuses([signature as never]).send()
        const s = value[0]
        if (s?.err) throw new Error('The swap failed on-chain (price moved or slippage). No tokens were bought.')
        if (s?.confirmationStatus === 'confirmed' || s?.confirmationStatus === 'finalized') break
        await new Promise((r) => setTimeout(r, 1000))
      }
      setStep({ signature, state: 'done' })
    } catch (e) {
      setStep({ message: formatError(e), state: 'error' })
    }
  }

  return (
    <View className="gap-3 rounded-2xl border border-neutral-300 p-4 dark:border-neutral-700">
      <Text className="text-xl font-bold text-black dark:text-white">Buy {report.symbol || 'it'} with SOL</Text>
      {!onMainnet ? (
        <Text className="text-sm text-neutral-500">Switch the network to Mainnet in Settings to buy. Scans always read mainnet.</Text>
      ) : (
        <>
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
          {quote.isLoading ? <ActivityIndicator /> : null}
          {quote.error ? <Text className="text-sm text-red-500">{(quote.error as Error).message}</Text> : null}
          {quote.data ? (
            <View className="gap-0.5">
              <Text className="text-black dark:text-white">
                You get about <Text className="font-bold">{out != null ? out.toLocaleString('en-US', { maximumSignificantDigits: 6 }) : '–'}</Text> {report.symbol}
              </Text>
              <Text className="text-sm" style={{ color: impact != null && impact > 3 ? '#EF4444' : '#737373' }}>
                Price impact {impact != null ? impact.toFixed(2) : '–'} % · slippage max 1 % · via {route || 'Jupiter'}
              </Text>
              {impact != null && impact > 3 ? (
                <Text className="text-sm text-red-500">Over 3 % impact: the pool is too thin for this size, and selling will hurt as much.</Text>
              ) : null}
            </View>
          ) : null}
          <Text className="text-xs leading-snug text-neutral-500">
            Before your wallet opens, Preflight checks that the swap spends exactly this SOL, buys this token, is paid by you alone and only calls Jupiter and
            token programs.
          </Text>
          {danger ? (
            <View className="flex-row items-center gap-3 rounded-xl bg-red-500/10 p-3">
              <Switch onValueChange={setAck} value={ack} />
              <Text className="flex-1 text-sm text-red-500">I read the red flags and accept I may lose everything I put in.</Text>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            className={`items-center rounded-xl py-3.5 ${danger && !ack ? 'bg-neutral-400' : danger ? 'bg-red-500' : 'bg-[#208AEF]'}`}
            disabled={(danger && !ack) || step.state === 'busy' || !quote.data}
            onPress={() => void buy()}
          >
            <Text className="text-base font-bold text-white">
              {step.state === 'busy' ? step.label : wallet.account ? `Buy for ${sol} SOL` : `Connect wallet and buy`}
            </Text>
          </Pressable>
        </>
      )}
      {step.state === 'error' ? <Text className="text-sm text-red-500">{step.message}</Text> : null}
      {step.state === 'done' ? (
        <Pressable onPress={() => void WebBrowser.openBrowserAsync(`https://solscan.io/tx/${step.signature}`)}>
          <Text className="text-sm font-semibold text-[#10B981]">Bought. View the transaction on Solscan ↗</Text>
        </Pressable>
      ) : null}
    </View>
  )
}
