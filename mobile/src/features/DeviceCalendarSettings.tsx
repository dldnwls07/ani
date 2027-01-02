import { useEffect, useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { useDeviceCalendar } from '@/hooks/useDeviceCalendar'
import { FormGroup, SheetForm } from '../ui/Form'
import { Button, LoadingRow, Notice, SwitchRow, Txt } from '../ui/primitives'
import { borders, colors, MIN_TOUCH_TARGET, ownerMeta, radius } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { ColorPicker } from './ColorPicker'

/** Which phone calendars the couple sees, their colors, and whether the phone shows the couple's schedules. */
export function DeviceCalendarSettings({ onSaved }: { onSaved: () => void }) {
  const {
    options,
    error,
    isDenied,
    isSaving,
    load,
    toggleImport,
    setCalendarColor,
    toggleExport,
    save,
  } = useDeviceCalendar(onSaved)
  const [editingColorId, setEditingColorId] = useState<string | null>(null)

  useEffect(() => {
    void load()
  }, [load])

  return (
    <SheetForm
      footer={
        <>
          <Notice
            message={error}
            action={
              isDenied
                ? { label: '설정 열기', onPress: () => void Linking.openSettings() }
                : undefined
            }
            onRetry={!options && !isDenied ? () => void load() : undefined}
          />
          {options && <Button label="저장" loading={isSaving} onPress={() => void save()} />}
        </>
      }
    >
      {!options && !error && <LoadingRow label="달력을 불러오고 있어요" />}
      {options && (
        <>
          <FormGroup>
            <SwitchRow
              label="우리사이 일정을 아이폰 달력에 넣기"
              value={options.isExporting}
              onToggle={toggleExport}
            />
          </FormGroup>
          {options.calendars.length > 0 && (
            <>
              <Txt variant="bodySm" color={colors.inkSoft}>
                켠 달력의 일정은 제목과 시간이 상대에게도 보여요
              </Txt>
              <FormGroup>
                {options.calendars.map(({ id, title, color }) => {
                  const override = options.calendarColors?.[id] ?? null
                  const activeColor = override ?? color ?? null
                  const dotColor = activeColor ?? ownerMeta.ME.dot
                  const isEditing = editingColorId === id
                  return (
                    <View key={id} style={styles.rowDivider}>
                      <View style={styles.calendarRow}>
                        <Touchable
                          accessibilityRole="button"
                          accessibilityLabel={`${title} 색상 바꾸기`}
                          accessibilityState={{ expanded: isEditing }}
                          onPress={() => setEditingColorId(isEditing ? null : id)}
                          style={styles.colorButton}
                        >
                          <View
                            style={[
                              styles.colorDot,
                              { backgroundColor: dotColor },
                              isEditing && styles.colorDotActive,
                            ]}
                          />
                        </Touchable>
                        <View style={styles.switchWrap}>
                          <SwitchRow
                            label={title}
                            hint={override ? '직접 지정' : undefined}
                            value={options.importedIds.includes(id)}
                            borderless
                            onToggle={() => toggleImport(id)}
                          />
                        </View>
                      </View>
                      {isEditing && (
                        <ColorPicker
                          value={activeColor}
                          previewLabel={title}
                          resetLabel={override ? '애플 달력 색' : undefined}
                          onChange={(next) => setCalendarColor(id, next)}
                        />
                      )}
                    </View>
                  )
                })}
              </FormGroup>
            </>
          )}
        </>
      )}
    </SheetForm>
  )
}

const styles = StyleSheet.create({
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  calendarRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  colorButton: {
    width: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorDot: {
    width: 22,
    height: 22,
    borderRadius: radius.full,
    borderWidth: borders.hairline,
    borderColor: colors.hairline,
  },
  colorDotActive: {
    borderWidth: 2,
    borderColor: colors.ink,
  },
  switchWrap: {
    flex: 1,
  },
})
