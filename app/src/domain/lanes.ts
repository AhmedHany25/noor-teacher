import type { Interval } from './freeTime'

/**
 * Places a day's items side by side so nothing covers anything else. Items that share time (directly or
 * through others) split the width evenly, and each spreads over the lanes left empty beside it. `minMinutes`: the shortest an item can be drawn.
 */
export function layoutLanes<T extends Interval>(items: T[], minMinutes = 0): { item: T; lane: number; lanes: number; span: number }[] {
  const end = (i: T) => Math.max(i.to, i.from + minMinutes)
  const sorted = [...items].sort((a, b) => a.from - b.from || end(b) - end(a))
  const out: { item: T; lane: number; lanes: number; span: number }[] = []
  let cluster: typeof out = []
  let laneEnds: number[] = []
  const close = () => {
    for (const p of cluster) {
      p.lanes = laneEnds.length
      const beside = cluster.filter((o) => o.lane > p.lane && o.item.from < end(p.item) && p.item.from < end(o.item))
      p.span = Math.min(p.lanes, ...beside.map((o) => o.lane)) - p.lane
    }
    out.push(...cluster)
    cluster = []
    laneEnds = []
  }
  for (const item of sorted) {
    if (laneEnds.length && item.from >= Math.max(...laneEnds)) close()
    let lane = laneEnds.findIndex((e) => e <= item.from)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = end(item)
    cluster.push({ item, lane, lanes: 1, span: 1 })
  }
  close()
  return out
}
