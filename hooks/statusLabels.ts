/** What a partner can set as their status, in the order it is offered. */
export const STATUS_LABELS = ['카페', '일하는 중', '이동 중', '식사 중', '집에서 휴식'] as const

export type StatusLabel = (typeof STATUS_LABELS)[number]
