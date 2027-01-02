import { StyleSheet, View } from 'react-native'
import type { Place } from '@/domain/course/entities/DateCourse'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { openLink } from '../ui/openLink'
import { IconButton, Txt } from '../ui/primitives'
import { borders, colors, MIN_TOUCH_TARGET, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

interface PlaceRowProps {
  place: Place
  actionLabel: string
  disabled?: boolean
  onPress: () => void
}

/** One place returned by a map service, with a separate button to open it in the map app. */
export function PlaceRow({ place, actionLabel, disabled, onPress }: PlaceRowProps) {
  const mapUrl = sanitizeExternalUrl(place.mapUrl)
  return (
    <View style={styles.place}>
      <Touchable
        accessibilityRole="button"
        accessibilityLabel={[place.name, place.address, actionLabel].filter(Boolean).join(', ')}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={styles.placeText}
      >
        <Txt variant="titleMd">{place.name}</Txt>
        {place.address ? (
          <Txt variant="bodySm" color={colors.inkSoft}>
            {place.address}
          </Txt>
        ) : null}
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
}

const styles = StyleSheet.create({
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderBottomWidth: borders.hairline,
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
