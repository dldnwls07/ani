import { serverDeps } from '@/infrastructure/di/server'
import { createDatePlannerHandler } from '@/infrastructure/api/handlers/datePlanner'

export const POST = createDatePlannerHandler(serverDeps)
