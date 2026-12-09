import { describe, expect, it } from 'vitest'
import { layoutLanes } from './lanes'

const i = (from: number, to: number) => ({ from, to })
const places = (list: { from: number; to: number }[], min?: number) => layoutLanes(list, min).map((p) => [p.item.from, p.lane, p.lanes])

describe('placing items side by side', () => {
  it('gives the whole width to items that only touch', () => {
    expect(places([i(60, 90), i(90, 120)])).toEqual([
      [60, 0, 1],
      [90, 0, 1],
    ])
  })

  it('splits the width between items that overlap, reusing a lane that became free', () => {
    expect(places([i(0, 100), i(10, 30), i(40, 60), i(100, 120)])).toEqual([
      [0, 0, 2],
      [10, 1, 2],
      [40, 1, 2],
      [100, 0, 1],
    ])
  })

  it('spreads an item over the lanes left empty beside it', () => {
    expect(layoutLanes([i(0, 100), i(0, 40), i(0, 20), i(50, 60)]).map((p) => [p.lane, p.span])).toEqual([
      [0, 1],
      [1, 1],
      [2, 1],
      [1, 2],
    ])
  })

  it('counts the drawn height of very short items', () => {
    expect(places([i(0, 10), i(10, 40)], 20)).toEqual([
      [0, 0, 2],
      [10, 1, 2],
    ])
  })
})
