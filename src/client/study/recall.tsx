/** 今日回顾：主页上的一叠卡片，和点开以后一张一张答的那一页。 */
import type { ReactNode } from 'react'
import { useEffect } from 'react'

import { dayNumber } from '../../model/course/types.js'
import type { QuizItem } from '../../model/course/types.js'
import { QuestionCard } from '../course/question-card.js'
import { COURSE_STYLES } from '../course/styles.js'
import { BOARD_STYLES } from '../lecture/styles.js'
import { STYLES } from '../styles.js'
import { useLocale } from '../text.js'
import { Cover } from '../ui/cover.js'
import { Backdrop } from '../ui/glass.js'
import { Icon } from '../ui/icons.js'
import { TutorFigure } from '../ui/tutor.js'
import { Trail } from './bar.js'
import { answerRecall, loadRecall, nextRecall, roundOf, startRecall, useRecall } from './recall-state.js'
import type { Entry, Round } from './recall-state.js'
import { goHome, openTopic } from './state.js'
import { STUDY_STYLES } from './styles.js'
import { useStudyText } from './text.js'
import { Style } from '../ui/style.js'

type Openable = (sessionId: string) => boolean
/** 今天到那一天还有几天。 */
const daysTo = (today: string, date: string): number => dayNumber(today, date) - 1

/** 主页上的入口。一道题都没做过的人看不到它。 */
export function RecallTeaser({ openable }: { readonly openable: Openable }): ReactNode {
  const copy = useStudyText()
  const { view } = useRecall()
  useEffect(() => { void loadRecall() }, [])
  if (!view) return null
  const { cards, week } = roundOf(view, openable)
  const soon = week.find((day) => day.count > 0)
  const count = cards.length
  if (count === 0 && !soon) return null
  return (
    <section className="dt2-recall" data-dt2-recall={count}>
      <span className="dt2-fan" data-empty={count === 0 ? '' : undefined} aria-hidden="true"><i /><i /><b>{count === 0 ? <Icon name="check" size={18} /> : count}</b></span>
      <div className="dt2-resume-body">
        <h2>{copy.recall}</h2>
        <p>{count > 0 ? copy.recallHint(count) : copy.recallNext(daysTo(view.today, soon!.date), soon!.count)}</p>
      </div>
      {count > 0 && <button type="button" className="dt2-btn" data-dt2-action="recall" onClick={() => startRecall(cards)}>{copy.recallGo}</button>}
    </section>
  )
}

/** 换过顺序的题，答完才有对错。 */
function itemOf({ card, order, chosen, reply }: Entry): QuizItem {
  const options = order.map((from) => card.options[from] ?? '')
  return chosen === undefined || !reply ? { question: card.question, options } : { question: card.question, options, chosen, right: order.indexOf(reply.right), why: reply.why, ...(reply.astray ? { astray: true } : {}) }
}

function Week({ week }: Pick<Round, 'week'>): ReactNode {
  const copy = useStudyText()
  const tag = useLocale() === 'zh' ? 'zh-CN' : 'en'
  const most = Math.max(1, ...week.map(({ count }) => count))
  if (week.every(({ count }) => count === 0)) return null
  return (
    <figure className="dt2-week">
      <figcaption>{copy.recallWeek}</figcaption>
      <ol>
        {week.map(({ date, count }) => (
          <li key={date} data-count={count}><span>{count > 0 ? count : ''}</span><i style={{ height: `${count === 0 ? 3 : 8 + (count / most) * 44}px` }} /><small>{new Date(`${date}T00:00`).toLocaleDateString(tag, { weekday: 'short' })}</small></li>
        ))}
      </ol>
    </figure>
  )
}

function Done({ deck, round }: { readonly deck: readonly Entry[]; readonly round: Round | null }): ReactNode {
  const copy = useStudyText()
  const first = deck.filter(({ again }) => !again)
  const right = first.filter(({ reply }) => reply?.correct).length
  const more = round?.cards ?? []
  return (
    <div className="dt2-recall-done" data-dt2-recall-done={`${right}/${first.length}`}>
      <TutorFigure />
      <div>
        <h2>{first.length === 0 ? copy.recallNone : copy.recallDone(right, first.length)}</h2>
        <span className="dt2-cq-row" aria-hidden="true">{first.map(({ card, reply }) => <i key={card.id} data-right={reply?.correct === true} />)}</span>
        {first.length > 0 && <p className="dt2-muted">{right === first.length ? copy.recallAll : copy.recallSome}</p>}
        {round && <Week week={round.week} />}
        <div className="dt2-row">
          <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" data-dt2-action="home" onClick={goHome}>{copy.recallHome}</button>
          {more.length > 0 && <button type="button" className="dt2-btn dt2-btn-lg" data-dt2-action="recall-more" onClick={() => startRecall(more)}>{copy.recallMore(more.length)}</button>}
        </div>
      </div>
    </div>
  )
}

export function RecallPage({ openable }: { readonly openable: Openable }): ReactNode {
  const copy = useStudyText()
  const { view, deck, at, busy, failed } = useRecall()
  const entry = deck[at]
  const card = entry?.card
  const due = entry?.reply?.due
  const lookBack = (): void => {
    if (!card) return
    openTopic(card.sessionId, { lessonId: card.lessonId })
  }
  return (
    <div className="dt2-home dt2-recall-page" data-dt2-root="recall">
      <Backdrop /><Style css={STYLES + BOARD_STYLES + STUDY_STYLES + COURSE_STYLES} />
      <header className="dt2-bar" data-window-drag="">
        <Trail levels={[{ at: 'home', label: copy.home, go: goHome }]} title={copy.recall} />
      </header>
      <div className="dt2-course">
        {!entry || !card ? <Done deck={deck} round={view && roundOf(view, openable)} /> : (
          <div className="dt2-cq">
            <div className="dt2-deck" data-left={Math.min(2, deck.length - at - 1)} key={`${card.id}:${entry.again}`}>
              <QuestionCard
                item={itemOf(entry)} at={at} total={deck.length} busy={busy} failed={failed}
                onPick={(choice) => { void answerRecall(choice) }} onNext={nextRecall}
                from={<span className="dt2-recall-from"><Cover title={card.topic} /><span>{entry.again ? copy.recallAgain : `${card.topic} · ${card.lesson}`}</span></span>}
                after={(
                  <p className="dt2-recall-due">
                    {!entry.again && due !== undefined && <span>{due === null ? copy.recallOver : copy.recallDue(daysTo(view?.today ?? due, due))}</span>}
                    <button type="button" className="dt2-btn-link" data-dt2-action="recall-lesson" onClick={lookBack}>{copy.recallLesson}</button>
                  </p>
                )}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
