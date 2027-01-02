import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { canConnectCalendar } from '@/hooks/useDeviceCalendar'
import { useSignOut } from '@/hooks/useSessionActions'
import { Button, Notice } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { space } from '../ui/theme'
import { DeviceCalendarSettings } from './DeviceCalendarSettings'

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
  const { signingOut, error, signOut } = useSignOut()
  return (
    <View style={[styles.menu, { paddingBottom }]}>
      <Notice message={error} />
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
