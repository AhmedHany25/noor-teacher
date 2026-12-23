import { useEffect, useState } from 'react'
import { useSessions } from '../../data/data'
import { gamesNews } from '../../domain/rewards'
import { CHEERS } from '../../lib/gameSounds'
import { toArabicDigits } from '../../lib/format'

/**
 * After games: the points they earned, and a full-screen celebration when the student reached a new level
 * or earned a badge. `count` = how many of the student's latest games to count (1, or a whole series), saved since `since`.
 */
export function RewardNews({ studentId, name, count, since = 0 }: { studentId: string; name: string; count: number; since?: number }) {
  const { items: sessions } = useSessions()
  // Only games saved since `since`: when nothing was saved (no lesson that day), older games are not counted again.
  const ats = sessions
    .flatMap((x) => x.notes?.[studentId]?.games ?? [])
    .map((g) => g.at)
    .filter((at) => at >= since)
    .sort((a, b) => b - a)
    .slice(0, count)
  const news = ats.length ? gamesNews(sessions, studentId, ats) : undefined
  const big = !!news && (!!news.level || news.badges.length > 0)
  const [closed, setClosed] = useState(false)
  useEffect(() => {
    if (big) CHEERS.trophy()
  }, [big])
  if (!news || news.points <= 0) return null
  return (
    <>
      <p className="reward-points" aria-live="polite">
        ⭐ +{toArabicDigits(news.points)} نقطة لـ{name}
      </p>
      {big && !closed && (
        <div className="reward-over" role="dialog" aria-modal="true" aria-label={news.level ? `مستوى جديد: ${news.level.name}` : 'وسام جديد'}>
          <div className="fx fx-ok fx-confetti fx-huge" aria-hidden="true">
            {Array.from({ length: 44 }, (_, i) => (
              <i key={i} style={{ ['--i' as string]: i % 18, ['--r' as string]: ((i * 37) % 100) / 100 }}>
                ●
              </i>
            ))}
          </div>
          <div className="reward-card">
            {news.level && (
              <>
                <span className="reward-icon">{news.level.icon}</span>
                <b className="reward-title">
                  {name} وصل لمستوى «{news.level.name}»
                </b>
              </>
            )}
            {news.badges.length > 0 && (
              <ul className="reward-badges" aria-label="أوسمة جديدة">
                {news.badges.map((b) => (
                  <li key={b.id}>
                    <span>{b.icon}</span>
                    <b>وسام «{b.title}»</b>
                    <small>{b.hint}</small>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setClosed(true)}>
              كمّل
            </button>
          </div>
        </div>
      )}
    </>
  )
}
