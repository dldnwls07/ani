import { serverDeps } from '@/infrastructure/di/server'
import { createNearbyPlacesHandler } from '@/infrastructure/api/handlers/nearbyPlaces'

export const POST = createNearbyPlacesHandler(serverDeps)
