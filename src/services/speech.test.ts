import { describe, expect, it } from 'vitest'
import { formatSpeed, SPEED_OPTIONS } from './speech'

describe('Playback Speed Service', () => {
  it('provides the correct speed options matching user requirements', () => {
    const values = SPEED_OPTIONS.map((opt) => opt.value)
    expect(values).toEqual([0.8, 1.0, 1.25, 1.5, 1.75, 2.0])

    const labels = SPEED_OPTIONS.map((opt) => opt.label)
    expect(labels).toEqual(['0.8x', '1.0x', '1.25x', '1.50x', '1.75x', '2x'])
  })

  it('formats speed labels accurately', () => {
    expect(formatSpeed(0.8)).toBe('0.8x')
    expect(formatSpeed(1.0)).toBe('1.0x')
    expect(formatSpeed(1.25)).toBe('1.25x')
    expect(formatSpeed(1.5)).toBe('1.50x')
    expect(formatSpeed(1.75)).toBe('1.75x')
    expect(formatSpeed(2.0)).toBe('2x')
  })
})
