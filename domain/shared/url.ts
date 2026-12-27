// ============================================================
// URL Sanitization Helper (Domain layer)
// Permits only http: and https: external links to block XSS URIs.
// ============================================================

export function sanitizeExternalUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    return parsed.toString()
  } catch {
    return null
  }
}
