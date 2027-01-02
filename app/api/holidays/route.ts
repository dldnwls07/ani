import { serverDeps } from '@/infrastructure/di/server'
import { createHolidaysHandler } from '@/infrastructure/api/handlers/holidays'

export const POST = createHolidaysHandler(serverDeps)
