/** 界面和宿主端之间的接口。 */
import type { AskEffortReply } from '../../model/own-model.js'
import type { TrialFrame, Circled, Cursor, Guess, LectureView, Locale, ToldLine } from '../../model/lecture/types.js'
import { provideArt } from './experiment/art.js'
import { provideCoverReader } from '../ui/cover.js'
import { post, request } from '../request.js'
import type { EarOffer } from './hear/ear.js'
import { hostEars } from './hear/host-ear.js'
import { boardPrefs } from './prefs.js'

export interface StateReply { readonly view: LectureView | null; readonly tutorRunning: boolean; readonly prompted?: boolean }
export interface LectureApi {
  state(): Promise<StateReply>
  start(input: { topic: string; background?: string; locale: Locale }): Promise<StateReply>
  /** `rate`：用几倍速在听，导师照这个算备好的课还能听多久。 */
  cursor(cursor: Cursor, rate: number): Promise<StateReply>
  anchor(segmentId: string, anchor: string): Promise<StateReply>
  guess(segmentId: string, target: string, guess: Guess): Promise<StateReply>
  reply(segmentId: string, text: string | null): Promise<StateReply>
  /** `circled`：圈着板上的哪一处问的。`known`：问的是已经记下来的事，下课的清单里不再多记一处。`point`：请导师补讲第几个知识点。 */
  question(text: string, circled?: Circled, known?: boolean, point?: number, trial?: TrialFrame): Promise<StateReply>
  /** 举手提问能选哪几档推理等级。没有导师在的地方没有这个。 */
  efforts?(): Promise<AskEffortReply>
  more(): Promise<StateReply>
  /** 学习者自己讲一遍，请导师听。没有导师在的地方没有这个。 */
  retell?(lines: readonly ToldLine[]): Promise<StateReply>
  /** 学习者开口讲时，有谁能把话变成字。没有这个就只能打字。 */
  ears?(locale: Locale): Promise<EarOffer>
}

const call = (path: string, body?: unknown): Promise<StateReply> =>
  body === undefined ? request<StateReply>(path, undefined, 'lecture') : post<StateReply>(path, body, 'lecture')

export function httpApi(sessionId: string): LectureApi {
  provideArt({}, async key => (await request<{ data: string }>(`/lab-art?key=${encodeURIComponent(key)}`, undefined, 'lecture')).data)
  provideCoverReader(async subject => (await request<{ data: string }>(`/cover?key=${encodeURIComponent(subject)}`, undefined, 'lecture')).data)
  return {
    state: () => call(`/state?sessionId=${encodeURIComponent(sessionId)}`),
    start: (input) => call('/start', { sessionId, ...input }),
    cursor: (cursor, rate) => call('/cursor', { sessionId, cursor, rate }),
    anchor: (segmentId, anchor) => call('/anchor', { sessionId, segmentId, anchor }),
    guess: (segmentId, target, guess) => call('/guess', { sessionId, segmentId, target, guess }),
    reply: (segmentId, text) => call('/reply', { sessionId, segmentId, text }),
    question: (text, circled, known, point, trial) => call('/question', { sessionId, text, circled, known, point, trial, effort: boardPrefs().effort || undefined }),
    efforts: () => request<AskEffortReply>(`/efforts?sessionId=${encodeURIComponent(sessionId)}`, { patience: 15_000 }, 'lecture'),
    more: () => call('/continue', { sessionId }),
    retell: (lines) => call('/retell', { sessionId, lines }),
    ears: hostEars,
  }
}
