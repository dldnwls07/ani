import { StyleSheet, View } from 'react-native'
import type { MapProvider } from '@/domain/user/entities/User'
import { Segmented, Txt } from '../ui/primitives'

const MAP_OPTIONS: { value: MapProvider; label: string }[] = [
  { value: 'NAVER', label: '네이버 지도' },
  { value: 'KAKAO', label: '카카오맵' },
]

interface MapPreferenceFieldProps {
  value: MapProvider | null
  onChange: (value: MapProvider) => void
}

/** Lets each person pick the map service they prefer for verified course links. */
export function MapPreferenceField({ value, onChange }: MapPreferenceFieldProps) {
  return (
    <View style={styles.field}>
      <Txt variant="labelMd">선호하는 지도</Txt>
      <Segmented label="선호하는 지도" options={MAP_OPTIONS} value={value} onChange={onChange} />
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: 6 },
})
