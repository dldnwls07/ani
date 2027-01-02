import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_GEMINI_MODEL,
  FALLBACK_GEMINI_MODEL,
  createGeminiClient,
  GeminiClient,
} from '@/infrastructure/ai/geminiClient'
import { createPlannerModel, text } from '@/infrastructure/ai/plannerModel'

const ok = () => Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: 'hi' }] } }] })
const fail = (code: number) => Response.json({ error: { code, message: 'upstream' } }, { status: code })

describe('Gemini model fallback', () => {
  let calls: string[]
  let client: GeminiClient
  const generate = () => client.generateJson({ contents: 'hello', timeoutMs: 15_000 })

  /** Routes each request by model and records the order in which models were called. */
  function stubModels(primary: (init?: RequestInit) => Response | Promise<Response>, fallback = ok) {
    vi.stubGlobal('fetch', async (url: unknown, init?: RequestInit) => {
      const isFallback = String(url).includes(FALLBACK_GEMINI_MODEL)
      calls.push(isFallback ? 'fallback' : 'primary')
      if (!isFallback) expect(String(url)).toContain(DEFAULT_GEMINI_MODEL)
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
    client = createGeminiClient()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('stays on the primary model while it works', async () => {
    stubModels(ok)
    await expect(generate()).resolves.toBe('hi')
    expect(calls).toEqual(['primary'])
  })

  it.each([429, 500, 503])('falls back on %i, skips the primary during cooldown, then retries it', async (status) => {
    stubModels(() => fail(status))
    await expect(generate()).resolves.toBe('hi')
    await expect(generate()).resolves.toBe('hi')
    expect(calls).toEqual(['primary', 'fallback', 'fallback'])

    vi.advanceTimersByTime(5 * 60_000)
    await generate()
    expect(calls.slice(3)).toEqual(['primary', 'fallback'])
  })

  it('limits the thinking of the primary only, which is too slow without it', async () => {
    const thinking: unknown[] = []
    vi.stubGlobal('fetch', async (_url: unknown, init?: RequestInit) => {
      thinking.push(JSON.parse(String(init?.body)).generationConfig.thinkingConfig)
      return thinking.length === 1 ? fail(503) : ok()
    })
    await generate()
    expect(thinking).toEqual([{ thinkingLevel: 'LOW' }, undefined])
  })

  it('falls back when the primary hangs, before the whole budget is spent', async () => {
    stubModels(
      (init) =>
        new Promise((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        })
    )
    const result = generate()
    await vi.advanceTimersByTimeAsync(10_500)
    await expect(result).resolves.toBe('hi')
    expect(calls).toEqual(['primary', 'fallback'])
  })

  it('does not start a fallback with no time left', async () => {
    stubModels(() => {
      vi.setSystemTime(Date.now() + 15_000)
      return fail(503)
    })
    await expect(generate()).rejects.toMatchObject({ statusCode: 503 })
    expect(calls).toEqual(['primary'])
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

describe('createPlannerModel', () => {
  const reply = (raw: string) => {
    const generateJson = vi.fn<GeminiClient['generateJson']>().mockResolvedValue(raw)
    const model = createPlannerModel({ assertConfigured: () => {}, generateJson })
    return { generateJson, ask: () => model.ask('hi', Date.now() + 10_000) }
  }

  it.each([
    ['plain JSON', '{"a":1}'],
    ['a code fence', '```json\n{"a":1}\n```'],
    ['JSON inside a sentence', '여기 있어요: {"a":1} 즐겁게 보내세요'],
  ])('reads %s', async (_name, raw) => {
    await expect(reply(raw).ask()).resolves.toEqual({ a: 1 })
  })

  it.each(['코스를 만들 수 없어요', '[1]', '{"a":', ''])('takes %j for no answer', async (raw) => {
    await expect(reply(raw).ask()).resolves.toBeNull()
  })

  it('tells the model not to use emoji', async () => {
    const { ask, generateJson } = reply('{}')
    await ask()
    expect(generateJson.mock.calls[0][0].systemInstruction).toContain('이모지')
  })

  it('removes the emoji it writes anyway and keeps text and numbers intact', () => {
    expect(text('반가워요! 💕 오늘은 2곳이에요 ❤️‍🔥✨')).toBe('반가워요! 오늘은 2곳이에요')
    expect(text('1️⃣ 성수동 👍🏽\n🇰🇷 서울 ©2027')).toBe('1 성수동\n 서울 ©2027')
    expect(text(3)).toBe('')
  })
})
