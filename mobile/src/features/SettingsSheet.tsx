import { useState } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { canConnectCalendar } from '@/hooks/useDeviceCalendar'
import { useConnectionDate, usePreferredMap, useSignOut } from '@/hooks/useSessionActions'
import { DatePickerField, IosDatePicker, useTodayEnd } from '../ui/DatePickerField'
import { Button, Notice } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { space } from '../ui/theme'
import { DeviceCalendarSettings } from './DeviceCalendarSettings'
import { MapPreferenceField } from './MapPreferenceField'

type SettingsPage = 'menu' | 'calendar' | 'firstDay'

export function SettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [page, setPage] = useState<SettingsPage>('menu')
  const todayEnd = useTodayEnd()
  const {
    connectionDate,
    saving: savingDate,
    error: dateError,
    changeConnectionDate,
    clearError: clearDateError,
  } = useConnectionDate()
  const close = () => {
    clearDateError()
    setPage('menu')
    onClose()
  }
  return (
    <Sheet
      visible={visible}
      onClose={close}
      onBack={page === 'menu' ? undefined : () => setPage('menu')}
      title={page === 'calendar' ? '아이폰 달력' : page === 'firstDay' ? '처음 만난 날' : '설정'}
    >
      {page === 'calendar' ? (
        <DeviceCalendarSettings onSaved={close} />
      ) : page === 'firstDay' ? (
        <IosDatePicker
          value={connectionDate}
          maximumDate={todayEnd}
          onConfirm={(date) => {
            setPage('menu')
            void changeConnectionDate(date)
          }}
        />
      ) : (
        <Menu
          connectionDate={connectionDate}
          todayEnd={todayEnd}
          savingDate={savingDate}
          dateError={dateError}
          onChangeDate={(date) => void changeConnectionDate(date)}
          onOpenFirstDay={
            Platform.OS === 'ios'
              ? () => {
                  clearDateError()
                  setPage('firstDay')
                }
              : undefined
          }
          onOpenCalendar={() => setPage('calendar')}
        />
      )}
    </Sheet>
  )
}

interface MenuProps {
  connectionDate: string
  todayEnd: Date
  savingDate: boolean
  dateError: string | null
  onChangeDate: (date: string) => void
  onOpenFirstDay?: () => void
  onOpenCalendar: () => void
}

function Menu({
  connectionDate,
  todayEnd,
  savingDate,
  dateError,
  onChangeDate,
  onOpenFirstDay,
  onOpenCalendar,
}: MenuProps) {
  const paddingBottom = useSheetBottomPadding()
  const { preferredMap, error: mapError, updatePreferredMap } = usePreferredMap()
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
        maximumDate={todayEnd}
        value={connectionDate}
        disabled={savingDate}
        onOpen={onOpenFirstDay}
        onChange={onChangeDate}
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
