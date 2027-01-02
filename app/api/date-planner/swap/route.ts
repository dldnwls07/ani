import { serverDeps } from '@/infrastructure/di/server'
import { createCourseSwapHandler } from '@/infrastructure/api/handlers/courseSwap'

export const POST = createCourseSwapHandler(serverDeps)
