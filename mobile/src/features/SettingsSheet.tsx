import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { canConnectCalendar } from '@/hooks/useDeviceCalendar'
import { useConnectionDate, usePreferredMap, useSignOut } from '@/hooks/useSessionActions'
import { DatePickerField } from '../ui/DatePickerField'
import { Button, Notice } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { space } from '../ui/theme'
import { DeviceCalendarSettings } from './DeviceCalendarSettings'
import { MapPreferenceField } from './MapPreferenceField'

export function SettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [showsCalendar, setShowsCalendar] = useState(false)
  const close = () => {
    setShowsCalendar(false)
    onClose()
  }
  return (
    <Sheet visible={visible} onClose={close} title={showsCalendar ? '아이폰 달력' : '설정'}>
      {showsCalendar ? (
        <DeviceCalendarSettings onSaved={close} />
      ) : (
        <Menu onOpenCalendar={() => setShowsCalendar(true)} />
      )}
    </Sheet>
  )
}

function Menu({ onOpenCalendar }: { onOpenCalendar: () => void }) {
  const paddingBottom = useSheetBottomPadding()
  const { preferredMap, error: mapError, updatePreferredMap } = usePreferredMap()
  const { connectionDate, error: dateError, changeConnectionDate } = useConnectionDate()
  const { signingOut, error, signOut } = useSignOut()
  return (
    <View style={[styles.menu, { paddingBottom }]}>
      <Notice message={error ?? mapError ?? dateError} />
      <MapPreferenceField
        value={preferredMap}
        hint={
          preferredMap === null
            ? '자주 쓰는 지도를 고르면 코스 링크를 그 지도 위주로 보여 드려요'
            : undefined
        }
        onChange={(map) => void updatePreferredMap(map)}
      />
      <DatePickerField
        label="처음 만난 날"
        maximumDate={new Date()}
        value={connectionDate}
        onChange={(date) => void changeConnectionDate(date)}
      />
      {canConnectCalendar() && (
        <Button kind="outline" label="아이폰 달력 연결" onPress={onOpenCalendar} />
      )}
      <Button
        kind="outline"
        label="로그아웃"
        loading={signingOut}
        onPress={() => void signOut()}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  menu: { gap: space.lg, padding: space.xl },
})
