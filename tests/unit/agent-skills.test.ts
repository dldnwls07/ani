import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '..', '..')
const SKILL = '.agents/skills/madia-uiux/SKILL.md'

describe('shared design skill', () => {
  it('is the same file for Claude and for agents that read .agents/', () => {
    expect(fs.realpathSync(path.join(ROOT, '.claude/skills/madia-uiux/SKILL.md'))).toBe(
      fs.realpathSync(path.join(ROOT, SKILL))
    )
  })

  it('is referenced from AGENTS.md, and every skill path there exists', () => {
    const agents = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8')
    const paths = agents.match(/\.(?:agents|claude)\/skills\/[\w-]+\/SKILL\.md/g) ?? []

    expect(paths).toContain(SKILL)
    for (const file of paths) expect(fs.existsSync(path.join(ROOT, file)), file).toBe(true)
  })
})
