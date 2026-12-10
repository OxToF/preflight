import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, View } from 'react-native'

import type { Check, CheckLevel, VerdictLevel } from '@/features/scan/data-access/api'

export const VERDICT_COLOR: Record<VerdictLevel, string> = { caution: '#F59E0B', clear: '#10B981', danger: '#EF4444' }
const VERDICT_ICON: Record<VerdictLevel, keyof typeof Ionicons.glyphMap> = {
  caution: 'warning',
  clear: 'shield-checkmark',
  danger: 'skull',
}
const VERDICT_WORD: Record<VerdictLevel, string> = { caution: 'CAUTION', clear: 'CLEAR', danger: 'DANGER' }

const CHECK_STYLE: Record<CheckLevel, { color: string; icon: keyof typeof Ionicons.glyphMap }> = {
  critical: { color: '#EF4444', icon: 'close-circle' },
  good: { color: '#10B981', icon: 'checkmark-circle' },
  info: { color: '#3B82F6', icon: 'information-circle' },
  warn: { color: '#F59E0B', icon: 'alert-circle' },
}

export function ScanUiVerdict({ level, score, headline }: { level: VerdictLevel; score: number; headline: string }) {
  const color = VERDICT_COLOR[level]
  return (
    <View className="flex-row items-center gap-4 rounded-2xl p-5" style={{ backgroundColor: color + '22', borderColor: color, borderWidth: 1.5 }}>
      <Ionicons color={color} name={VERDICT_ICON[level]} size={44} />
      <View className="flex-1 gap-1">
        <Text className="text-2xl font-extrabold" style={{ color }}>
          {VERDICT_WORD[level]}
        </Text>
        <Text className="text-base font-semibold text-black dark:text-white">{headline}</Text>
      </View>
      <View className="items-center">
        <Text className="text-3xl font-extrabold" style={{ color }}>
          {score}
        </Text>
        <Text className="text-xs text-neutral-500">risk /100</Text>
      </View>
    </View>
  )
}

export function ScanUiCheck({ check }: { check: Check }) {
  const s = CHECK_STYLE[check.level]
  return (
    <View className="flex-row gap-3 py-2">
      <Ionicons color={s.color} name={s.icon} size={22} />
      <View className="flex-1">
        <Text className="font-semibold text-black dark:text-white">{check.title}</Text>
        <Text className="text-sm leading-snug text-neutral-500">{check.detail}</Text>
      </View>
    </View>
  )
}

export function ScanUiStat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <View className="min-w-[30%] flex-1 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-900">
      <Text className="text-xs text-neutral-500">{label}</Text>
      <Text className="text-base font-bold text-black dark:text-white" style={tone ? { color: tone } : undefined}>
        {value}
      </Text>
    </View>
  )
}
