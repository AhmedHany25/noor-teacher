import { describe, expect, it } from 'vitest'
import { boardIdFor, nearStroke, strokePath, type BoardStroke } from './board'

const line: BoardStroke = { id: 's', t: 'stroke', tool: 'pen', color: '#000', w: 10, pts: [0, 0, 100, 0] }

describe('board', () => {
  it('erases a stroke only when the finger touches it', () => {
    expect(nearStroke(line, 50, 8, 4)).toBe(true)
    expect(nearStroke(line, 50, 30, 4)).toBe(false)
    expect(nearStroke(line, 130, 0, 4)).toBe(false)
    expect(nearStroke({ ...line, pts: [10, 10] }, 12, 12, 4)).toBe(true)
  })
  it('draws a dot and a smooth line', () => {
    expect(strokePath([5, 5])).toBe('M5 5l0.1 0')
    expect(strokePath([0, 0, 10, 10, 20, 0])).toBe('M0 0Q10 10 15 5L20 0')
  })
  it('keeps one board per student and a shared one', () => {
    expect(boardIdFor('st1')).toBe('st1')
    expect(boardIdFor(undefined)).toBe('general')
  })
})
