import * as Linking from 'expo-linking'

/** Where the provider sends the person back to. */
export const oauthRedirectUrl = Linking.createURL('auth/callback')
