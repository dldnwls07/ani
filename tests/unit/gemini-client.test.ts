import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_GEMINI_MODEL,
  FALLBACK_GEMINI_MODEL,
  generateGeminiText,
  getGeminiModelName,
  resetGeminiFallbackForTesting,
  stripEmoji,
} from '@/infrastructure/ai/geminiClient'

const ok = () => Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: 'hi' }] } }] })
const fail = (code: number) => Response.json({ error: { code, message: 'upstream' } }, { status: code })
const generate = () => generateGeminiText({ contents: 'hello', timeoutMs: 15_000 })

describe('generateGeminiText model fallback', () => {
  let calls: string[]

  /** Routes each request by model and records the order in which models were called. */
  function stubModels(primary: (init?: RequestInit) => Response | Promise<Response>, fallback = ok) {
    vi.stubGlobal('fetch', async (url: unknown, init?: RequestInit) => {
      const isFallback = String(url).includes(FALLBACK_GEMINI_MODEL)
      calls.push(isFallback ? 'fallback' : 'primary')
      return isFallback ? fallback() : primary(init)
    })
  }

  beforeEach(() => {
    calls = []
    vi.useFakeTimers()
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    vi.stubEnv('GEMINI_MODEL', '')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    resetGeminiFallbackForTesting()
  })

  afterEach(() => {
    resetGeminiFallbackForTesting()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('stays on the primary model while it works', async () => {
    stubModels(ok)
    await expect(generate()).resolves.toBe('hi')
    expect(calls).toEqual(['primary'])
  })

  it.each([429, 503])('falls back on %i, skips the primary during cooldown, then retries it', async (status) => {
    stubModels(() => fail(status))
    await expect(generate()).resolves.toBe('hi')
    await expect(generate()).resolves.toBe('hi')
    expect(calls).toEqual(['primary', 'fallback', 'fallback'])
    expect(getGeminiModelName()).toBe(FALLBACK_GEMINI_MODEL)

    vi.advanceTimersByTime(5 * 60_000)
    expect(getGeminiModelName()).toBe(DEFAULT_GEMINI_MODEL)
    await generate()
    expect(calls.slice(3)).toEqual(['primary', 'fallback'])
  })

  it('falls back when the primary hangs, before the whole budget is spent', async () => {
    stubModels(
      (init) =>
        new Promise((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        })
    )
    const result = generate()
    await vi.advanceTimersByTimeAsync(9_000)
    await expect(result).resolves.toBe('hi')
    expect(calls).toEqual(['primary', 'fallback'])
  })

  it('does not hide request errors behind the fallback', async () => {
    stubModels(() => fail(400))
    await expect(generate()).rejects.toMatchObject({ statusCode: 502 })
    expect(calls).toEqual(['primary'])
  })

  it('reports unavailable when both models fail', async () => {
    stubModels(() => fail(503), () => fail(503))
    await expect(generate()).rejects.toMatchObject({ statusCode: 503 })
    expect(calls).toEqual(['primary', 'fallback'])
  })
})

describe('stripEmoji', () => {
  it('removes emoji from replies and keeps the text, numbers and JSON intact', () => {
    expect(stripEmoji('반가워요! 💕 오늘은 2곳이에요 ❤️‍🔥✨')).toBe('반가워요! 오늘은 2곳이에요')
    expect(stripEmoji('1️⃣ 성수동 👍🏽\n🇰🇷 서울 ©2027')).toBe('1 성수동\n 서울 ©2027')
    expect(JSON.parse(stripEmoji('{"title":"💕 성수 코스","n":3}'))).toEqual({ title: ' 성수 코스', n: 3 })
  })

  it('applies to every model reply and tells the model not to use emoji', async () => {
    let body = ''
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    vi.stubGlobal('fetch', async (_url: unknown, init?: RequestInit) => {
      body = String(init?.body)
      return Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: '안녕하세요 😊' }] } }] })
    })
    await expect(generateGeminiText({ contents: 'hi', timeoutMs: 15_000 })).resolves.toBe('안녕하세요')
    expect(body).toContain('이모지')
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })
})
