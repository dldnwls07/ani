// ============================================================
// Links that open a route in KakaoMap (Domain layer)
// https://apis.map.kakao.com/web/guide/ (길찾기 바로가기)
// ============================================================
import type { CourseTransport } from '@/domain/course/entities/CourseAnswers'
import type { Coordinates } from '@/domain/course/entities/DateCourse'

export interface RouteStop extends Partial<Coordinates> {
  readonly name: string
}

export interface RouteLink {
  readonly from: string
  readonly to: string
  readonly url: string
}

const MODES: Record<CourseTransport, string> = { WALK: 'walk', TRANSIT: 'traffic', CAR: 'car' }
/** Start, destination and up to five places between them. Public transport takes none between. */
const MAX_STOPS = 7

/** One link for the whole route, or one for each part when KakaoMap cannot show it at once. */
export function getKakaoRouteLinks(
  stops: readonly RouteStop[],
  transport: CourseTransport | null
): RouteLink[] {
  const mode = MODES[transport ?? 'WALK']
  const known = stops.filter(({ lat, lng }) => lat !== undefined && lng !== undefined)
  const step = (transport === 'TRANSIT' ? 2 : MAX_STOPS) - 1

  const links: RouteLink[] = []
  for (let i = 0; i < known.length - 1; i += step) {
    const part = known.slice(i, i + step + 1)
    const path = part.map(
      // Commas and slashes separate the parts of the link.
      ({ name, lat, lng }) => `${encodeURIComponent(name.replace(/[,/]/g, ' '))},${lat},${lng}`
    )
    links.push({
      from: part[0].name,
      to: part[part.length - 1].name,
      url: `https://map.kakao.com/link/by/${mode}/${path.join('/')}`,
    })
  }
  return links
}
