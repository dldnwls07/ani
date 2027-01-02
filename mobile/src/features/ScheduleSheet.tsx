import { ReactNode, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ATTENDEE_OPTIONS, EDIT_SCOPE_OPTIONS, getDeleteLabel } from '@/hooks/scheduleLabels'
import { useAnniversaryForm } from '@/hooks/useAnniversaryForm'
import type { ScheduleForm } from '@/hooks/useScheduleForm'
import { FormGroup, FormRow, FormTextRow, FormTitleInput, SheetForm } from '../ui/Form'
import { Icon } from '../ui/Icon'
import { Button, IconButton, Notice, Segmented, SwitchRow, Txt } from '../ui/primitives'
import { Sheet } from '../ui/Sheet'
import { colors, MIN_TOUCH_TARGET, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { AnniversaryFields } from './AnniversaryFields'
import { ColorFields } from './ColorFields'
import { DeleteButton } from './DeleteButton'
import { PlaceSearchView } from './PlaceSearchView'
import { RecurrenceFields } from './RecurrenceFields'
import { ReminderFields } from './ReminderFields'
import { ScheduleRangeFields } from './ScheduleRangeFields'

type EntryKind = 'schedule' | 'anniversary'
const ENTRY_KINDS: { value: EntryKind; label: string }[] = [
  { value: 'schedule', label: '일정' },
  { value: 'anniversary', label: '기념일' },
]

interface ScheduleSheetProps {
  form: ScheduleForm
  /** The day a new entry starts on. */
  day: Date
  onAnniversarySaved: () => void
}

export function ScheduleSheet({ form, day, onAnniversarySaved }: ScheduleSheetProps) {
  const [kind, setKind] = useState<EntryKind>('schedule')
  const [isSearchingPlace, setIsSearchingPlace] = useState(false)
  const isEdit = form.editing !== null
  const showPlaceSearch = isSearchingPlace && (kind === 'schedule' || isEdit)
  const title = showPlaceSearch ? '장소 검색' : isEdit ? '일정 수정' : '새로 추가'

  const anniversary = useAnniversaryForm({
    initialDay: day,
    onSaved: onAnniversarySaved,
    onDone: () => close(),
  })

  const close = () => {
    form.close()
    anniversary.reset()
    setKind('schedule')
    setIsSearchingPlace(false)
  }

  const switcher = !isEdit && (
    <Segmented label="추가할 항목" options={ENTRY_KINDS} value={kind} onChange={setKind} />
  )

  return (
    <Sheet
      visible={form.isOpen}
      onClose={close}
      onBack={showPlaceSearch ? () => setIsSearchingPlace(false) : undefined}
      title={title}
      heightRatio={showPlaceSearch ? 0.85 : undefined}
    >
      {showPlaceSearch ? (
        <PlaceSearchView
          initialValue={form.location}
          onSelect={(placeName) => {
            form.setLocation(placeName)
            setIsSearchingPlace(false)
          }}
        />
      ) : kind === 'schedule' || isEdit ? (
        <ScheduleFields
          form={form}
          top={switcher}
          onSearchPlace={() => setIsSearchingPlace(true)}
        />
      ) : (
        <AnniversaryFields form={anniversary} top={switcher} />
      )}
    </Sheet>
  )
}

function ScheduleFields({
  form,
  top,
  onSearchPlace,
}: Pick<ScheduleSheetProps, 'form'> & { top: ReactNode; onSearchPlace: () => void }) {
  return (
    <SheetForm
      footer={
        <>
          <Notice message={form.error} />
          <Button
            label="저장"
            loading={form.pending === 'save'}
            disabled={!form.canSave}
            onPress={() => void form.save()}
          />
        </>
      }
    >
      {top}
      {form.canChooseScope && form.canEditSeries && (
        <Segmented
          label="수정할 범위"
          options={EDIT_SCOPE_OPTIONS}
          value={form.scope}
          onChange={form.chooseScope}
        />
      )}
      <FormGroup>
        <FormTitleInput
          label="일정 제목"
          maxLength={100}
          value={form.title}
          onChangeText={form.setTitle}
        />
      </FormGroup>
      <FormGroup>
        <SwitchRow label="종일" value={form.times.isAllDay} onToggle={form.times.toggleAllDay} />
        <ScheduleRangeFields times={form.times} />
      </FormGroup>
      <FormGroup>
        {!form.isPrivate && (
          <FormRow label="누구 일정">
            <View style={styles.attendee}>
              <Segmented
                label="누구 일정"
                options={ATTENDEE_OPTIONS}
                value={form.attendee}
                onChange={form.setAttendee}
              />
            </View>
          </FormRow>
        )}
        <LocationField
          value={form.location}
          onPress={onSearchPlace}
          onClear={() => form.setLocation('')}
        />
      </FormGroup>
      <MoreFields form={form} />
      {form.canDelete && (
        <DeleteButton
          key={form.scope}
          label={getDeleteLabel(form.canChooseScope ? form.scope : null)}
          disabled={form.pending === 'save'}
          onDelete={form.remove}
        />
      )}
    </SheetForm>
  )
}

/** What few schedules need. The button names what it opens. */
function MoreFields({ form }: Pick<ScheduleSheetProps, 'form'>) {
  if (!form.showsMore) {
    const names = [form.repeat && '반복', form.reminder && '알림', form.canChangePrivacy && '나만 보기', '색', '메모']
    return (
      <Button
        small
        kind="soft"
        icon="add"
        label={names.filter(Boolean).join(' · ')}
        onPress={form.showMore}
        style={styles.more}
      />
    )
  }
  return (
    <FormGroup>
      {form.repeat && <RecurrenceFields repeat={form.repeat} />}
      <ReminderFields form={form} />
      {form.canChangePrivacy && (
        <SwitchRow
          label="나만 보기"
          hint="상대에게는 빈 시간으로 보여요"
          value={form.isPrivate}
          onToggle={form.togglePrivate}
        />
      )}
      <ColorFields form={form} />
      <FormTextRow label="메모" multiline value={form.notes} onChangeText={form.setNotes} />
    </FormGroup>
  )
}

function LocationField({
  value,
  onPress,
  onClear,
}: {
  value: string
  onPress: () => void
  onClear: () => void
}) {
  return (
    <FormRow label="장소">
      <Touchable
        accessibilityRole="button"
        accessibilityLabel={value ? `장소 ${value}` : '장소'}
        onPress={onPress}
        style={styles.location}
      >
        {value !== '' && (
          <Txt variant="bodyMd" numberOfLines={1} style={styles.locationText}>
            {value}
          </Txt>
        )}
        <Icon name="chevron_right" size={18} color={colors.inkSoft} />
      </Touchable>
      {value !== '' && (
        <IconButton
          icon="close"
          label="장소 비우기"
          size={32}
          iconSize={16}
          color={colors.inkSoft}
          onPress={onClear}
          style={styles.clearLocation}
        />
      )}
    </FormRow>
  )
}

const styles = StyleSheet.create({
  attendee: { flex: 1, paddingVertical: space.sm },
  location: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: space.xs,
    minHeight: MIN_TOUCH_TARGET,
  },
  locationText: { flexShrink: 1 },
  clearLocation: { alignSelf: 'center' },
  more: { alignSelf: 'flex-start' },
})
