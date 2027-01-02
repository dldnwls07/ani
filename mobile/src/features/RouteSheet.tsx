import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { COURSE_TRANSPORTS, CourseTransport } from '@/domain/course/entities/CourseAnswers'
import { COURSE_LABELS } from '@/domain/course/entities/courseLabels'
import type { DayRouteStop } from '@/hooks/useDayRoute'
import { Segmented, Txt } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { colors, space } from '../ui/theme'
import { RouteLinks } from './RouteLinks'

const OPTIONS = COURSE_TRANSPORTS.map((value) => ({ value, label: COURSE_LABELS.transport[value] }))

/** The route of a day in the calendar. How they travel is not saved there, so it is asked. */
export function RouteSheet({ stops, onClose }: { stops: DayRouteStop[] | null; onClose: () => void }) {
  const [transport, setTransport] = useState<CourseTransport>('WALK')
  const paddingBottom = useSheetBottomPadding()

  return (
    <Sheet visible={stops !== null} onClose={onClose} title="이날 경로" subtitle="카카오맵에서 열려요">
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom }]}>
        <View style={styles.stops}>
          {stops?.map(
            ({ name, address }, index) =>
              address && (
                <View key={index}>
                  <Txt variant="labelLg">{name}</Txt>
                  <Txt variant="bodySm" color={colors.inkSoft}>
                    {address}
                  </Txt>
                </View>
              )
          )}
        </View>
        <Segmented label="이동 방법" options={OPTIONS} value={transport} onChange={setTransport} />
        {stops && <RouteLinks stops={stops} transport={transport} />}
      </ScrollView>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  stops: { gap: space.sm },
  content: { gap: space.lg, paddingHorizontal: space.xl, paddingTop: space.md },
})
