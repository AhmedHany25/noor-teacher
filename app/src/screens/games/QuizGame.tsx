import { AyahPlayer } from '../../components/AyahPlayer'
import { questionAyahs } from '../../domain/recitation'
import { useEffect, useState } from 'react'
import type { GameInfo } from '../../domain/gameCatalog'
import type { QuranText } from '../../domain/mushaf'
import { quizQuestions, type Question, type QuizType } from '../../domain/quiz'
import { toArabicDigits } from '../../lib/format'
import { useFeedback, useFinish, useScore, type GameSetup, type Judgement } from './gameHooks'
import { GameFrame, JudgeBar, Progress, ResultView } from './shared'

/** Picked when the time ran out in «تحدّي بالوقت» (matches no option). */
const TIME_UP = '\u0000'

/** One memorisation game: the student answers aloud and the teacher judges, or taps one of the options. */
export function QuizGame({ info, setup, quran }: { info: GameInfo; setup: GameSetup; quran: QuranText }) {
  const [round, setRound] = useState(0)
  return <QuizRound key={round} info={info} setup={setup} quran={quran} onAgain={() => setRound((r) => r + 1)} />
}

function QuizRound({ info, setup, quran, onAgain }: { info: GameInfo; setup: GameSetup; quran: QuranText; onAgain: () => void }) {
  const [questions] = useState<Question[]>(() => info.id === 'weak' ? weakQuestions(quran, setup) : quizQuestions(info.id as QuizType, quran, setup.surahs, Math.random, setup.count, setup.places))
  const [i, setI] = useState(0)
  const [shown, setShown] = useState(false)
  const [picked, setPicked] = useState<string>()
  const [saved, setSaved] = useState(false)
  const { score, review, add } = useScore()
  const fb = useFeedback(setup.style)
  const finish = useFinish(info, setup)
  const tap = info.choice && setup.mode === 'tap'
  const x = questions[i]

  // Space shows the answer (teacher judging), on a keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' && !tap && (e.target as HTMLElement).tagName !== 'BUTTON') {
        e.preventDefault()
        setShown(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tap])

  // «تحدّي بالوقت»: seconds left on this question; when time runs out it counts as wrong.
  const [clock, setClock] = useState({ i: 0, left: setup.timer })
  const left = clock.i === i ? clock.left : setup.timer
  const answered = !!picked || shown
  useEffect(() => {
    if (!setup.timer || answered || i >= questions.length) return
    const t = setTimeout(() => {
      if (left - 1 > 0) return setClock({ i, left: left - 1 })
      setClock({ i, left: 0 })
      if (tap) {
        setPicked(TIME_UP)
        fb.bad()
      } else setShown(true)
    }, 1000)
    return () => clearTimeout(t)
    // fb is a fresh object each render; only the clock matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, answered, setup.timer, i, questions.length, tap])

  // No questions possible: in a series, move on to the next game.
  useEffect(() => {
    if (!questions.length) setup.session?.onDone({ ok: 0, help: 0, bad: 0 }, [])
  }, [questions.length, setup.session])

  function next(j: Judgement) {
    const r = add(j, x.review)
    if (!tap) fb.judge(j, info.id === 'weak')
    if (i + 1 < questions.length) {
      setI(i + 1)
      setShown(false)
      setPicked(undefined)
    } else {
      setSaved(finish(r))
      setI(questions.length)
    }
  }

  if (!questions.length) {
    return (
      <GameFrame info={info} setup={setup}>
        <section className="empty card">
          <p>السور المختارة مش كفاية للعبة دي. اختار سور أكتر من صفحة الألعاب.</p>
        </section>
      </GameFrame>
    )
  }

  if (i >= questions.length) {
    if (setup.session) return null
    return (
      <GameFrame info={info} setup={setup}>
        <ResultView info={info} setup={setup} score={score} review={review} saved={saved} onAgain={onAgain} />
      </GameFrame>
    )
  }

  return (
    <GameFrame info={info} setup={setup} score={score}>
      {fb.layer}
      <section className="game-card card" aria-label="السؤال">
        <Progress i={i} n={questions.length} />
        {setup.timer > 0 && (
          <div className={`game-timer${left <= 5 ? ' is-low' : ''}`} role="timer" aria-label={`فاضل ${toArabicDigits(Math.max(0, left))} ثانية`}>
            <i style={{ width: `${(Math.max(0, left) / setup.timer) * 100}%` }} />
            <span>{answered ? '' : left > 0 ? `⏱ ${toArabicDigits(left)}` : 'الوقت خلص'}</span>
          </div>
        )}
        <p className="game-ask">{x.ask}</p>
        {x.plain && <p className="game-plain">{x.plain}</p>}
        {x.quran && <p className="game-quran">{x.quran}</p>}

        {x.options && (tap || shown) && (
          <div className="game-options">
            {x.options.map((o) => {
              const state = !(picked || shown) ? '' : o === x.answer ? ' is-right' : o === picked ? ' is-wrong' : ''
              return (
                <button
                  key={o}
                  type="button"
                  className={`game-option${x.optionsAreQuran ? ' is-quran' : ''}${state}`}
                  disabled={!tap || !!picked}
                  onClick={() => {
                    setPicked(o)
                    if (o === x.answer) fb.ok(info.id === 'weak')
                    else fb.bad()
                  }}
                >
                  {o}
                </button>
              )
            })}
          </div>
        )}

        {!x.options && shown && (
          <div className="game-answer">
            <span className="field-hint">الإجابة</span>
            <p className={x.answerIsQuran ? 'game-quran' : 'game-plain'}>{x.answer}</p>
          </div>
        )}
        {!tap && !shown && (
          <button type="button" className="btn btn-quiet game-reveal" onClick={() => setShown(true)}>
            {x.options ? 'اعرض الاختيارات' : 'اعرض الإجابة'}
          </button>
        )}
        {(shown || picked) && <p className="game-where field-hint">{x.review}</p>}
        {(shown || picked) && questionAyahs(x) && <AyahPlayer key={i} range={questionAyahs(x)!} compact />}
      </section>

      {tap ? (
        picked && (
          <div className="game-next">
            <b>{picked === x.answer ? 'صح، برافو!' : picked === TIME_UP ? 'الوقت خلص. الإجابة الصح متعلّم عليها بالأخضر' : 'الإجابة الصح متعلّم عليها بالأخضر'}</b>
            <button type="button" className="btn btn-primary" onClick={() => next(picked === x.answer ? 'ok' : 'bad')}>
              {i + 1 < questions.length ? 'التالي' : setup.session ? 'اللعبة اللي بعدها' : 'النتيجة'}
            </button>
          </div>
        )
      ) : (
        <JudgeBar onJudge={next} />
      )}
    </GameFrame>
  )
}

/** «من غلطاته»: for each weak ayah (most repeated first), complete it or find its missing word. */
function weakQuestions(quran: QuranText, setup: GameSetup): Question[] {
  const out: Question[] = []
  for (const p of setup.weak) {
    if (out.length >= setup.count) break
    // Complete it or find the missing word; a short ayah (under 4 words) asks for the next or previous one.
    const first: QuizType = out.length % 2 === 0 ? 'from' : 'missing'
    const kinds: QuizType[] = [first, first === 'from' ? 'missing' : 'from', 'next', 'prev']
    let q: Question | undefined
    for (const k of kinds) if (!q) q = quizQuestions(k, quran, [p.s], Math.random, 1, [p], true)[0]
    if (q) out.push({ ...q, ask: `${q.ask} (غلط فيها ${p.times === 2 ? 'مرتين' : p.times > 2 ? `${toArabicDigits(p.times)} مرات` : 'قبل كده'})` })
  }
  return out
}
