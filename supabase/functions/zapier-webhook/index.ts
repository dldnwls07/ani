// Supabase Database Webhook -> Zapier notification Edge Function
// Requires both SUPABASE_WEBHOOK_SECRET and ZAPIER_WEBHOOK_URL in Supabase Secrets.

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
  try {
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

    const payload = await req.json()
    const { type, table, record } = payload ?? {}

    // This webhook sees every row regardless of RLS, so only shared schedules may leave the database.
    const isSharedSchedule = table === 'schedules' && record?.schedule_type === 'SHARED'
    // A changed or cancelled occurrence of a series is not a new schedule.
    const isNewSchedule = isSharedSchedule && type === 'INSERT' && !record.recurring_schedule_id
    if (isNewSchedule && record.title) {
      const { title, start_datetime, couple_id } = record

      const zapierPayload = {
        event: 'new_schedule',
        couple_id,
        title,
        date: start_datetime,
        message: `커플 캘린더에 새로운 일정 "${title}"이(가) 등록되었습니다!`,
      }

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 10_000)
      try {
        const response = await fetch(zapierUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(zapierPayload),
          signal: controller.signal,
        })

        if (!response.ok) {
          throw new Error(`Zapier returned status: ${response.status}`)
        }
      } finally {
        clearTimeout(timer)
      }

      return new Response(
        JSON.stringify({ success: true, message: 'Successfully triggered Zapier webhook' }),
        { headers: { 'Content-Type': 'application/json' }, status: 200 }
      )
    }

    return new Response(
      JSON.stringify({ message: 'Event ignored (not a relevant table/action)' }),
      { headers: { 'Content-Type': 'application/json' }, status: 200 }
    )
  } catch (err: unknown) {
    console.error('[zapier-webhook] Processing error:', err)
    return new Response(JSON.stringify({ error: 'Webhook processing failed' }), {
      headers: { 'Content-Type': 'application/json' },
      status: 500,
    })
  }
})
