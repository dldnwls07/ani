import type {
  CourseBudget,
  CourseFood,
  CourseMood,
  CourseTimeSlot,
  CourseTransport,
} from '@/domain/course/entities/CourseAnswers'
import type { PlaceKind, SwapReason } from '@/domain/course/entities/DateCourse'

/** One wording for each answer, read by the couple on screen and by the model in the prompt. */
export const COURSE_LABELS: {
  timeSlot: Record<CourseTimeSlot, string>
  moods: Record<CourseMood, string>
  foods: Record<CourseFood, string>
  budget: Record<CourseBudget, string>
  transport: Record<CourseTransport, string>
  swapReasons: Record<SwapReason, string>
  placeKinds: Record<PlaceKind, string>
} = {
  timeSlot: { ALL_DAY: '하루 종일', AFTERNOON: '오후', EVENING: '저녁' },
  moods: {
    CALM: '조용한',
    LIVELY: '활기찬',
    ROMANTIC: '로맨틱한',
    UNIQUE: '색다른',
    ACTIVE: '몸을 움직이는',
    NATURE: '자연이 있는',
  },
  foods: {
    KOREAN: '한식',
    JAPANESE: '일식',
    CHINESE: '중식',
    WESTERN: '양식',
    ASIAN: '아시아 음식',
    DESSERT: '디저트',
  },
  budget: {
    UNDER_50K: '5만 원 아래',
    UNDER_100K: '10만 원 아래',
    OVER_100K: '10만 원 넘어도 괜찮아요',
  },
  transport: { WALK: '걸어서', TRANSIT: '대중교통', CAR: '자동차' },
  swapReasons: { CLOSER: '더 가까운 곳', OTHER_KIND: '다른 종류로', QUIETER: '더 조용한 곳' },
  placeKinds: { RESTAURANT: '식당', CAFE: '카페', SIGHT: '볼거리' },
}
