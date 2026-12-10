import Ionicons from '@expo/vector-icons/Ionicons'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'

import { fmtUsd, useWalletBags } from '@/features/scan/data-access/api'
import { ScanUiAttribution } from '@/features/scan/ui/scan-ui-attribution'
import { ScanUiTokenAvatar } from '@/features/scan/ui/scan-ui-token-avatar'
import { VERDICT_COLOR } from '@/features/scan/ui/scan-ui-verdict'

/** "Check my bags": every token in the connected wallet, each with its verdict. */
export function ScanFeatureBags({ owner }: { owner: string }) {
  const router = useRouter()
  const [on, setOn] = useState(false)
  const { data, error, isFetching } = useWalletBags(owner, on)
  const danger = data?.tokens.filter((t) => t.level === 'danger').length ?? 0

  return (
    <View className="gap-3 rounded-2xl border border-neutral-300 p-4 dark:border-neutral-700">
      <View className="flex-row items-center gap-2">
        <Ionicons color="#208AEF" name="shield-half" size={22} />
        <Text className="flex-1 text-xl font-bold text-black dark:text-white">Check my bags</Text>
      </View>
      {!on ? (
        <>
          <Text className="text-sm text-neutral-500">Scan every token in this wallet for red flags: printable supply, freeze, Token-2022 traps, thin liquidity.</Text>
          <Pressable className="items-center rounded-xl bg-[#208AEF] py-3" onPress={() => setOn(true)}>
            <Text className="font-bold text-white">Scan my wallet</Text>
          </Pressable>
        </>
      ) : null}
      {isFetching ? <ActivityIndicator /> : null}
      {error ? <Text className="text-sm text-red-500">{(error as Error).message}</Text> : null}
      {data ? (
        <>
          <Text className="text-sm text-neutral-500">
            {data.tokens.length
              ? `${danger ? `${danger} token${danger > 1 ? 's' : ''} with red flags. ` : 'No red flags in your largest holdings. '}Showing ${data.tokens.length} of ${data.total}.`
              : 'No tokens in this wallet yet.'}
          </Text>
          {data.tokens.map((t) => (
            <Pressable className="flex-row items-center gap-3 py-1 active:opacity-60" key={t.mint} onPress={() => router.push({ params: { q: t.mint }, pathname: '/report' })}>
              <ScanUiTokenAvatar symbol={t.symbol} uri={t.image} />
              <View className="flex-1">
                <Text className="font-semibold text-black dark:text-white" numberOfLines={1}>
                  {t.symbol || t.name} <Text className="font-normal text-neutral-500">{fmtUsd(t.valueUsd)}</Text>
                </Text>
                <Text className="text-xs text-neutral-500" numberOfLines={1}>
                  {t.topFlag ?? 'No red flags found'}
                </Text>
              </View>
              {t.level ? (
                <Text className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ backgroundColor: VERDICT_COLOR[t.level] }}>
                  {t.level.toUpperCase()}
                </Text>
              ) : null}
            </Pressable>
          ))}
          <ScanUiAttribution />
        </>
      ) : null}
    </View>
  )
}
