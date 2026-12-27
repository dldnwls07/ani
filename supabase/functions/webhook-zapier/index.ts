// Deprecated duplicate of zapier-webhook; fail closed with secret & URL checks until removed.

async function timingSafeEqual(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder()
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ])
  const bytesA = new Uint8Array(hashA)
  const bytesB = new Uint8Array(hashB)
  let diff = 0
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i]
  }
  return diff === 0
}

function isAllowedZapierUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'hooks.zapier.com' &&
      parsed.port === '' &&
      !parsed.username &&
      !parsed.password &&
      parsed.pathname.startsWith('/hooks/catch/')
    )
  } catch {
    return false
  }
}

Deno.serve(async (req) => {
  const webhookSecret = Deno.env.get('SUPABASE_WEBHOOK_SECRET')?.trim()
  const zapierUrl = Deno.env.get('ZAPIER_WEBHOOK_URL')?.trim()

  if (!webhookSecret || !zapierUrl || !isAllowedZapierUrl(zapierUrl)) {
    return new Response(
      JSON.stringify({ error: 'Webhook function is not properly configured' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }

  const authHeader = req.headers.get('Authorization') ?? ''
  if (!(await timingSafeEqual(authHeader, `Bearer ${webhookSecret}`))) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  return new Response(
    JSON.stringify({ error: 'Deprecated endpoint; use zapier-webhook instead.' }),
    { status: 410, headers: { 'Content-Type': 'application/json' } }
  )
})
