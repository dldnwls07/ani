import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useShallow } from 'zustand/react/shallow'
import { SWAPS_PER_RECOMMENDATION } from '@/domain/course/entities/CourseAnswers'
import { COURSE_LABELS } from '@/domain/course/entities/courseLabels'
import {
  DateCourse,
  MAX_SWAP_TEXT_LENGTH,
  Place,
  PLACE_KINDS,
  PlaceKind,
  SWAP_REASONS,
  SwapReason,
} from '@/domain/course/entities/DateCourse'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import { useNearbyPlaces } from '@/hooks/useNearbyPlaces'
import { openLink } from '../ui/openLink'
import {
  Button,
  Chip,
  Field,
  IconButton,
  LoadingRow,
  Notice,
  Segmented,
  Txt,
} from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { colors, MIN_TOUCH_TARGET, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

interface StopSheetProps {
  course: DateCourse
  /** The stop to change, or null while the sheet is closed. */
  itemIndex: number | null
  onClose: () => void
}

/** Two ways to another place for a stop: ask the AI, or pick from what the map shows nearby. */
export function StopSheet({ course, itemIndex, onClose }: StopSheetProps) {
  const item = itemIndex === null ? null : course.items[itemIndex]
  const paddingBottom = useSheetBottomPadding()

  return (
    <Sheet
      visible={item !== null}
      onClose={onClose}
      title="다른 곳으로 바꾸기"
      subtitle={item ? `${item.time} ${item.place}` : undefined}
      heightRatio={0.85}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { paddingBottom }]}
      >
        {itemIndex !== null && (
          <>
            <AskForAnother
              canBeCloser={course.items.length > 1}
              itemIndex={itemIndex}
              onSwapped={onClose}
            />
            <NearbyPlaces course={course} itemIndex={itemIndex} onPicked={onClose} />
          </>
        )}
      </ScrollView>
    </Sheet>
  )
}

interface AskForAnotherProps {
  itemIndex: number
  /** With a single stop there is nothing to be closer to. */
  canBeCloser: boolean
  onSwapped: () => void
}

function AskForAnother({ itemIndex, canBeCloser, onSwapped }: AskForAnotherProps) {
  const { result, isSwapping, swapError, swapPlace } = useDatePlannerStore(
    useShallow((s) => ({
      result: s.result,
      isSwapping: s.isSwapping,
      swapError: s.swapError,
      swapPlace: s.swapPlace,
    }))
  )
  const [reasons, setReasons] = useState<SwapReason[]>([])
  const [text, setText] = useState('')
  const swapsLeft = result?.swapsLeft ?? 0
  const isUsedUp = swapsLeft <= 0

  const toggle = (reason: SwapReason) =>
    setReasons((all) => (all.includes(reason) ? all.filter((r) => r !== reason) : [...all, reason]))
  const ask = async () => {
    if (await swapPlace(itemIndex, { reasons, text: text.trim() })) onSwapped()
  }

  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Txt variant="titleMd" accessibilityRole="header">
          AI에게 부탁하기
        </Txt>
        <Txt variant="labelSm" color={colors.inkSoft} tabular>
          {isUsedUp ? `${SWAPS_PER_RECOMMENDATION}번 모두 썼어요` : `${swapsLeft}번 남음`}
        </Txt>
      </View>
      {!isUsedUp && (
        <>
          <View style={styles.chips}>
            {SWAP_REASONS.filter((reason) => canBeCloser || reason !== 'CLOSER').map((reason) => (
              <Chip
                key={reason}
                kind={reasons.includes(reason) ? 'charcoal' : 'card'}
                label={COURSE_LABELS.swapReasons[reason]}
                selected={reasons.includes(reason)}
                disabled={isSwapping}
                onPress={() => toggle(reason)}
              />
            ))}
          </View>
          <Field
            label="직접 쓰기"
            placeholder="예: 디저트가 있는 카페"
            value={text}
            maxLength={MAX_SWAP_TEXT_LENGTH}
            editable={!isSwapping}
            onChangeText={setText}
          />
        </>
      )}
      <Notice message={swapError} />
      {!isUsedUp && (
        <Button
          kind="charcoal"
          label="이 장소만 바꾸기"
          loading={isSwapping}
          disabled={reasons.length === 0 && !text.trim()}
          onPress={() => void ask()}
        />
      )}
    </View>
  )
}

const KIND_OPTIONS = PLACE_KINDS.map((value) => ({ value, label: COURSE_LABELS.placeKinds[value] }))

interface NearbyPlacesProps {
  course: DateCourse
  itemIndex: number
  onPicked: () => void
}

function NearbyPlaces({ course, itemIndex, onPicked }: NearbyPlacesProps) {
  const answers = useDatePlannerStore((s) => s.answers)
  const isSwapping = useDatePlannerStore((s) => s.isSwapping)
  const replaceItem = useDatePlannerStore((s) => s.replaceItem)
  const item = course.items[itemIndex]
  const [kind, setKind] = useState<PlaceKind>(
    PLACE_KINDS.find((value) => value === item.category) ?? 'SIGHT'
  )
  // Without an area from the couple or the AI, the district of the stop says where it is.
  const area = course.area || (item.address ?? '').split(' ').slice(0, 2).join(' ')
  const { places, error, isLoading, retry } = useNearbyPlaces(area, kind, answers?.foods)
  const choices = places?.filter(({ name }) => course.items.every(({ place }) => place !== name))

  const pick = ({ name, ...place }: Place) => {
    const { time, endTime } = item
    replaceItem(itemIndex, {
      ...place,
      time,
      endTime,
      place: name,
      recommendation: '',
      category: kind,
      verified: true,
    })
    onPicked()
  }

  return (
    <View style={styles.section}>
      <Txt variant="titleMd" accessibilityRole="header">
        {area} 둘러보기
      </Txt>
      <Segmented label="장소 종류" options={KIND_OPTIONS} value={kind} onChange={setKind} />
      <Txt variant="bodySm" color={colors.inkSoft}>
        지도 검색 결과 그대로예요. 피할 음식이나 예산은 걸러지지 않았어요.
      </Txt>
      {isLoading && <LoadingRow label="장소를 찾고 있어요" />}
      <Notice message={error} onRetry={retry} />
      {choices?.length === 0 && <Txt color={colors.inkSoft}>찾은 장소가 없어요.</Txt>}
      <View>
        {choices?.map((place) => {
          const mapUrl = sanitizeExternalUrl(place.mapUrl)
          return (
            <View key={`${place.source}-${place.name}-${place.address}`} style={styles.place}>
              <Touchable
                accessibilityRole="button"
                accessibilityLabel={`${place.name}, ${place.address}, 이곳으로 바꾸기`}
                accessibilityState={{ disabled: isSwapping }}
                disabled={isSwapping}
                onPress={() => pick(place)}
                style={styles.placeText}
              >
                <Txt variant="titleMd">{place.name}</Txt>
                <Txt variant="bodySm" color={colors.inkSoft}>
                  {place.address}
                </Txt>
              </Touchable>
              {mapUrl && (
                <IconButton
                  icon="open_in_new"
                  label={`${place.name} 지도에서 보기`}
                  onPress={() => void openLink(mapUrl)}
                />
              )}
            </View>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  content: { gap: space.section, paddingHorizontal: space.xl, paddingTop: space.md },
  section: { gap: space.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  placeText: {
    flex: 1,
    justifyContent: 'center',
    gap: 2,
    minHeight: MIN_TOUCH_TARGET,
    paddingVertical: space.md,
  },
})
