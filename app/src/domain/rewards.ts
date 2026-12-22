/**
 * Points, levels and badges, all worked out from what is already recorded in lessons: nothing is entered twice.
 * A point for every thing the teacher already records — attendance, new memorisation, homework, the rating, games.
 */
import type { Session } from './attendance'
import { placesIn } from './gamePlaces'
import { ayahCount } from './quran'

export const POINTS = {
  present: 5,
  ayah: 2,
  homeworkDone: 10,
  homeworkPartial: 5,
  excellent: 15,
  veryGood: 10,
  good: 5,
  gameOk: 2,
  gameHelp: 1,
}

export type PointParts = { attendance: number; memorized: number; homework: number; rating: number; games: number }
export const PART_TEXT: Record<keyof PointParts, string> = { attendance: 'الحضور', memorized: 'الحفظ الجديد', homework: 'الواجب', rating: 'التقييم', games: 'الألعاب' }

const zero = (): PointParts => ({ attendance: 0, memorized: 0, homework: 0, rating: 0, games: 0 })
const sum = (p: PointParts) => p.attendance + p.memorized + p.homework + p.rating + p.games

/** One lesson's points for one student, by kind. `skipGames` leaves out games played at those times (to see the points before them). */
export function lessonPoints(x: Session, studentId: string, skipGames: number[] = []): PointParts {
  const p = zero()
  if (x.attendance[studentId]?.status === 'p') p.attendance = POINTS.present
  const n = x.notes?.[studentId]
  if (!n) return p
  if (n.memorized) p.memorized = placesIn(n.memorized).length * POINTS.ayah
  if (n.homeworkStatus === 'done') p.homework = POINTS.homeworkDone
  else if (n.homeworkStatus === 'partial') p.homework = POINTS.homeworkPartial
  if (n.rating === 'excellent') p.rating = POINTS.excellent
  else if (n.rating === 'very_good') p.rating = POINTS.veryGood
  else if (n.rating === 'good') p.rating = POINTS.good
  for (const g of n.games ?? []) if (!skipGames.includes(g.at)) p.games += g.ok * POINTS.gameOk + g.help * POINTS.gameHelp
  return p
}

export type Points = { total: number; parts: PointParts }

/** A student's points from lessons between two dates (inclusive, «YYYY-MM-DD»; open ends = all). */
export function pointsOf(sessions: Session[], studentId: string, from = '', to = '9999', skipGames: number[] = []): Points {
  const parts = zero()
  for (const x of sessions) {
    if (x.date < from || x.date > to) continue
    if (!x.attendance[studentId] && !x.notes?.[studentId]) continue
    const p = lessonPoints(x, studentId, skipGames)
    for (const k of Object.keys(parts) as (keyof PointParts)[]) parts[k] += p[k]
  }
  return { total: sum(parts), parts }
}

export type Level = { at: number; icon: string; name: string }
export const LEVELS: Level[] = [
  { at: 0, icon: '🌱', name: 'مبتدئ' },
  { at: 100, icon: '🌿', name: 'مجتهد' },
  { at: 300, icon: '🌳', name: 'متقدم' },
  { at: 600, icon: '🌟', name: 'متميز' },
  { at: 1000, icon: '🌙', name: 'نجم الحفظ' },
  { at: 2000, icon: '👑', name: 'بطل الحفظ' },
]

/** The level for a number of points, the next one, and how far along the way to it (0–100). */
export function levelOf(points: number): { level: Level; next?: Level; left: number; pct: number } {
  let i = 0
  while (i + 1 < LEVELS.length && points >= LEVELS[i + 1].at) i++
  const level = LEVELS[i]
  const next = LEVELS[i + 1]
  if (!next) return { level, left: 0, pct: 100 }
  return { level, next, left: next.at - points, pct: Math.round(((points - level.at) / (next.at - level.at)) * 100) }
}

export type BadgeId = 'first' | 'streak8' | 'surah' | 'ayahs100' | 'homework10' | 'excellent5' | 'games50' | 'games200' | 'sharp'
export type BadgeInfo = { id: BadgeId; icon: string; title: string; hint: string }
export const BADGES: BadgeInfo[] = [
  { id: 'first', icon: '👣', title: 'أول خطوة', hint: 'حضر أول حصة' },
  { id: 'streak8', icon: '🔥', title: 'ملتزم', hint: '٨ حصص حضور ورا بعض من غير غياب' },
  { id: 'surah', icon: '📖', title: 'أول سورة', hint: 'خلّص حفظ سورة كاملة' },
  { id: 'ayahs100', icon: '💯', title: '١٠٠ آية', hint: 'حفظ ١٠٠ آية جديدة' },
  { id: 'homework10', icon: '📚', title: 'واجبه دايمًا جاهز', hint: 'عمل الواجب ١٠ مرات' },
  { id: 'excellent5', icon: '⭐', title: 'ممتاز ٥ مرات', hint: 'أخد «ممتاز» في ٥ حصص' },
  { id: 'games50', icon: '🎯', title: '٥٠ إجابة صح', hint: '٥٠ إجابة صح في الألعاب' },
  { id: 'games200', icon: '🏆', title: '٢٠٠ إجابة صح', hint: '٢٠٠ إجابة صح في الألعاب' },
  { id: 'sharp', icon: '🧠', title: 'دقيق', hint: '٩٠٪ من إجاباته صح، في ٣٠ إجابة على الأقل' },
]

export type Earned = { id: BadgeId; date: string }

/** The badges a student has earned, each with the lesson date it was earned in, oldest first. */
export function badgesOf(sessions: Session[], studentId: string, skipGames: number[] = []): Earned[] {
  const mine = sessions.filter((x) => x.attendance[studentId] || x.notes?.[studentId]).sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
  const out: Earned[] = []
  const has = new Set<BadgeId>()
  const earn = (id: BadgeId, date: string) => {
    if (has.has(id)) return
    has.add(id)
    out.push({ id, date })
  }
  let streak = 0
  let ayahs = 0
  let homework = 0
  let excellent = 0
  let ok = 0
  let answers = 0
  const covered = new Map<number, Set<number>>()
  for (const x of mine) {
    const st = x.attendance[studentId]?.status
    if (st === 'p') {
      earn('first', x.date)
      if (++streak >= 8) earn('streak8', x.date)
    } else if (st === 'a') streak = 0
    const n = x.notes?.[studentId]
    if (!n) continue
    if (n.memorized) {
      const places = placesIn(n.memorized)
      ayahs += places.length
      for (const p of places) {
        const set = covered.get(p.s) ?? new Set<number>()
        set.add(p.a)
        covered.set(p.s, set)
        if (set.size >= ayahCount(p.s)) earn('surah', x.date)
      }
      if (ayahs >= 100) earn('ayahs100', x.date)
    }
    if (n.homeworkStatus === 'done' && ++homework >= 10) earn('homework10', x.date)
    if (n.rating === 'excellent' && ++excellent >= 5) earn('excellent5', x.date)
    for (const g of n.games ?? []) {
      if (skipGames.includes(g.at)) continue
      ok += g.ok
      answers += g.ok + g.help + g.bad
    }
    if (ok >= 50) earn('games50', x.date)
    if (ok >= 200) earn('games200', x.date)
    if (answers >= 30 && ok / answers >= 0.9) earn('sharp', x.date)
  }
  return out
}

export const badgeInfo = (id: BadgeId) => BADGES.find((b) => b.id === id)!

/** What some games just changed: points won, a new level, new badges. */
export function gamesNews(sessions: Session[], studentId: string, gameAts: number[]): { points: number; level?: Level; badges: BadgeInfo[] } {
  const now = pointsOf(sessions, studentId).total
  const before = pointsOf(sessions, studentId, '', '9999', gameAts).total
  const a = levelOf(before).level
  const b = levelOf(now).level
  const had = new Set(badgesOf(sessions, studentId, gameAts).map((x) => x.id))
  const badges = badgesOf(sessions, studentId)
    .filter((x) => !had.has(x.id))
    .map((x) => badgeInfo(x.id))
  return { points: now - before, ...(b.at > a.at ? { level: b } : {}), badges }
}
