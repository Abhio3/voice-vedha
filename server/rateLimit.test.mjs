import { describe, expect, it, beforeEach } from 'vitest'
import { allowGemini, _resetForTests } from './rateLimit.mjs'

const req = { headers: {}, socket: { remoteAddress: '203.0.113.7' } }

describe('allowGemini', () => {
  beforeEach(() => _resetForTests())

  it('allows up to the transcribe cap', () => {
    for (let i = 0; i < 10; i++) expect(allowGemini(req, 'transcribe').ok).toBe(true)
    expect(allowGemini(req, 'transcribe').ok).toBe(false)
  })

  it('hourly cap blocks after 40 gemini calls across kinds', () => {
    for (let i = 0; i < 10; i++) expect(allowGemini(req, 'transcribe').ok).toBe(true)
    for (let i = 0; i < 30; i++) expect(allowGemini(req, 'speak').ok).toBe(true)
    expect(allowGemini(req, 'extract').ok).toBe(false)
  })
})