import { StyleSheet, View } from 'react-native'
import type { CourseTransport } from '@/domain/course/entities/CourseAnswers'
import { getKakaoRouteLinks, RouteStop } from '@/domain/course/utils/kakaoRoute'
import { openLink } from '../ui/openLink'
import { Button, Txt } from '../ui/primitives'
import { colors, space } from '../ui/theme'

interface RouteLinksProps {
  stops: RouteStop[]
  transport: CourseTransport | null
}

/** Opens the stops in KakaoMap. Public transport needs one link for each part of the way. */
export function RouteLinks({ stops, transport }: RouteLinksProps) {
  const links = getKakaoRouteLinks(stops, transport)
  const unknown = stops.filter(({ lat, lng }) => lat === undefined || lng === undefined)
  const known = stops.length - unknown.length

  return (
    <View style={styles.links}>
      {links.length === 0 && (
        <Txt color={colors.inkSoft}>지도에서 찾은 장소가 두 곳보다 적어서 경로를 열 수 없어요.</Txt>
      )}
      {links.length > 1 && (
        <Txt variant="bodySm" color={colors.inkSoft}>
          카카오맵은 전체 경로를 한 번에 못 보여 줘서 구간별로 열어요.
        </Txt>
      )}
      {links.map(({ from, to, url }, index) => (
        <Button
          key={`${index}-${url}`}
          kind="outline"
          icon="open_in_new"
          label={links.length === 1 ? '카카오맵에서 경로 보기' : `${from} → ${to}`}
          onPress={() => void openLink(url)}
        />
      ))}
      {links.length > 0 && known > 2 && transport !== 'TRANSIT' && (
        <Txt variant="bodySm" color={colors.inkSoft}>
          여러 곳을 잇는 경로는 카카오맵 앱이 있어야 보여요.
        </Txt>
      )}
      {links.length > 0 && unknown.length > 0 && (
        <Txt variant="bodySm" color={colors.inkSoft}>
          지도에서 찾지 못해 빠진 곳: {unknown.map(({ name }) => name).join(', ')}
        </Txt>
      )}
    </View>
  )
}

const styles = StyleSheet.create({ links: { gap: space.sm } })
