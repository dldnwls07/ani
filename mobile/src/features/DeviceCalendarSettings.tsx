import { useEffect } from 'react'
import { Linking } from 'react-native'
import { useDeviceCalendar } from '@/hooks/useDeviceCalendar'
import { FormGroup, SheetForm } from '../ui/Form'
import { Button, LoadingRow, Notice, SwitchRow, Txt } from '../ui/primitives'
import { colors } from '../ui/theme'

/** Which phone calendars the couple sees, and whether the phone shows the couple's schedules. */
export function DeviceCalendarSettings({ onSaved }: { onSaved: () => void }) {
  const { options, error, isDenied, isSaving, load, toggleImport, toggleExport, save } =
    useDeviceCalendar(onSaved)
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
                {options.calendars.map(({ id, title }) => (
                  <SwitchRow
                    key={id}
                    label={title}
                    value={options.importedIds.includes(id)}
                    onToggle={() => toggleImport(id)}
                  />
                ))}
              </FormGroup>
            </>
          )}
        </>
      )}
    </SheetForm>
  )
}
