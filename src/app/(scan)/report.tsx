import { useLocalSearchParams } from 'expo-router'

import { ScanFeatureReport } from '@/features/scan/scan-feature-report'

export default function Report() {
  const { q } = useLocalSearchParams<{ q: string }>()
  return <ScanFeatureReport q={String(q ?? '')} />
}
