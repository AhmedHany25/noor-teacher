import { describe, expect, it } from 'vitest'
import { boardIdFor, fitInk, inkOn, nearStroke, shapePath, strokePath, touchesInk, type BoardStroke } from './board'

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

describe('board shapes', () => {
  const box = { id: 'b', t: 'shape' as const, kind: 'rect' as const, x1: 0, y1: 0, x2: 100, y2: 50, ci: 0, w: 6 }
  it('draws a box and an arrow with a head', () => {
    expect(shapePath(box)).toBe('M0 0H100V50H0Z')
    expect(shapePath({ ...box, kind: 'arrow', x1: 0, y1: 0, x2: 100, y2: 0 }).match(/M/g)).toHaveLength(3)
  })
  it('erases a box by its edge, not its middle', () => {
    expect(touchesInk(box, 50, 2, 4)).toBe(true)
    expect(touchesInk(box, 50, 25, 4)).toBe(false)
    expect(touchesInk({ ...box, kind: 'ellipse' }, 100, 25, 4)).toBe(true)
  })
})

describe('drawings on a picture', () => {
  const pic = { x: 100, y: 100, w: 200, h: 100 }
  const on: BoardStroke = { id: 'on', t: 'stroke', tool: 'pen', w: 4, pts: [120, 120, 180, 150] }
  const off: BoardStroke = { id: 'off', t: 'stroke', tool: 'pen', w: 4, pts: [400, 400, 420, 420] }
  it('finds the lines drawn on it', () => {
    expect(inkOn(pic, [on, off]).map((s) => s.id)).toEqual(['on'])
  })
  it('moves and grows them with the picture', () => {
    expect(fitInk(on, 100, 100, 50, 10).pts).toEqual([170, 130, 230, 160])
    expect(fitInk(on, 100, 100, 0, 0, 2)).toMatchObject({ pts: [140, 140, 260, 200], w: 8 })
  })
})
