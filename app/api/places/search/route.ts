import { serverDeps } from '@/infrastructure/di/server'
import { createSearchPlacesHandler } from '@/infrastructure/api/handlers/searchPlaces'

export const POST = createSearchPlacesHandler(serverDeps)
