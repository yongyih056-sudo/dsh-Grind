/**
 * `dtutor` 存储域（per-record 布局，版本固定为 1）的声明与串行读写层。
 *
 * - 写入串行：所有跨表或带校验的写操作都在同一条串行队列里执行，避免并发覆盖。
 * - 防覆盖：地图和大纲按最新版本写入；回答只能由插件写入且不覆盖已有回答。
 * - 红线：不存掌握状态；self-rate 和 choice 题的 solid 分别存成 claimed 和 partial；确认标志只给 HTTP 用。
 */
import { randomUUID } from 'node:crypto'
import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain'
import type { Domain, DomainFacility } from '@deepseek-ai/dsh-storage-domain'

import {
  blueprintKey, BlueprintSchema, ConceptMapSchema, GoalSchema, INTAKE_FIELDS,
  ProbeSchema, SAFE_KEY, SessionLinkSchema,
} from '../model/schema.js'
import type { Answer, Blueprint, ConceptMap, Goal, IntakeField, Locale, Probe, SessionLink, Verdict } from '../model/schema.js'
import { deriveGoalView, TUTOR_SILENT_THRESHOLD } from '../model/derive.js'
import type { GoalView } from '../model/derive.js'
import {
  applyMapOperations, checkBlueprintRevision, prepareBlueprint, prepareDiagnosisEnd, prepareJudgment, StoreError, validateAskAgainstView,
} from './store-ops.js'
import { carryRows, type Carried } from './carry.js'
import { eraseGoal } from './erase-goal.js'
import type { AskInput, CreateBlueprintInput, EditBlueprintInput, JudgeInput, MapOp, TutorBlueprintAttempt } from './store-ops.js'

export { StoreError, type AskInput, type JudgeInput, type MapOp, type StoreErrorCode } from './store-ops.js'

export const DTUTOR_DOMAIN_NAME = 'dtutor'
export const DTUTOR_DOMAIN_VERSION = 1

export const dtutorDomain = defineDomain({
  name: DTUTOR_DOMAIN_NAME,
  version: DTUTOR_DOMAIN_VERSION,
  layout: 'per-record',
  invalidRecords: 'backup-and-skip',
  tables: {
    goals: domainTable<string, Goal>(GoalSchema),
    session_links: domainTable<string, SessionLink>(SessionLinkSchema),
    maps: domainTable<string, ConceptMap>(ConceptMapSchema),
    probes: domainTable<string, Probe>(ProbeSchema),
    blueprints: domainTable<string, Blueprint>(BlueprintSchema),
  },
})

export type DtutorDomain = Domain<typeof dtutorDomain>

const makeId = (prefix: string): string => `${prefix}-${randomUUID().replace(/-/g, '').slice(0, 12)}`

export class DtutorStore {
  private readonly domain: DtutorDomain
  private writeChain: Promise<void> = Promise.resolve()
  /** 各会话在 diagnosing 阶段连续结束的、学习者发言后未调用 tutor_* 的回合数（仅放内存，宿主重启清零）。 */
  private readonly silentTurnCounts = new Map<string, number>()

  constructor(domain: DtutorDomain) {
    this.domain = domain
  }

  get name(): string { return this.domain.name }
  close(): Promise<void> { return this.domain.close() }
  erase(sessionId: string): Promise<void> { return this.withWrite(() => eraseGoal(this.domain, sessionId)) }
  carry(from: string, to: string): Promise<Carried> { return this.withWrite(async () => ({ session_links: await carryRows(this.domain.table('session_links'), from, to) })) }

  private withWrite<T>(task: () => Promise<T>): Promise<T> {
    const run = this.writeChain.then(task, task)
    this.writeChain = run.then(() => undefined, () => undefined)
    return run
  }

  getGoal(goalId: string): Goal | undefined { return this.domain.table('goals').get(goalId) }
  getSessionLink(sessionId: string): SessionLink | undefined { return this.domain.table('session_links').get(sessionId) }
  linkedSessionIds(): string[] { return [...this.domain.table('session_links').entries()].map(([id]) => id) }
  getMap(goalId: string): ConceptMap | undefined { return this.domain.table('maps').get(goalId) }
  getBlueprint(goalId: string, rev: number) { return this.domain.table('blueprints').get(blueprintKey(goalId, rev)) }

  getGoalForSession(sessionId: string): Goal | undefined {
    const link = this.getSessionLink(sessionId)
    return link === undefined ? undefined : this.getGoal(link.goalId)
  }

  listProbes(goalId: string): Probe[] {
    const out: Probe[] = []
    for (const [, p] of this.domain.table('probes').entries()) if (p.goalId === goalId) out.push(p)
    return out.sort((a, b) => a.seq - b.seq)
  }

  listBlueprints(goalId: string): Blueprint[] {
    const out: Blueprint[] = []
    for (const [, b] of this.domain.table('blueprints').entries()) if (b.goalId === goalId) out.push(b)
    return out.sort((a, b) => a.rev - b.rev)
  }

  goalView(goalId: string): GoalView | undefined {
    const goal = this.getGoal(goalId)
    if (goal === undefined) return undefined
    return deriveGoalView({ goal, map: this.getMap(goalId), probes: this.listProbes(goalId), blueprints: this.listBlueprints(goalId) })
  }

  goalViewForSession(sessionId: string): GoalView | undefined {
    const link = this.getSessionLink(sessionId)
    if (link === undefined) return undefined
    const view = this.goalView(link.goalId)
    if (view === undefined) return undefined
    if (view.phase === 'diagnosing' && this.getTutorSilentCount(sessionId) >= TUTOR_SILENT_THRESHOLD) {
      return { ...view, tutorSilent: true }
    }
    return view
  }

  getTutorSilentCount(sessionId: string): number {
    return this.silentTurnCounts.get(sessionId) ?? 0
  }

  finishSilentTurn(sessionId: string): void {
    if (this.goalViewForSession(sessionId)?.phase === 'diagnosing') {
      this.silentTurnCounts.set(sessionId, this.getTutorSilentCount(sessionId) + 1)
    }
  }

  resetTutorSilent(sessionId: string): void {
    this.silentTurnCounts.delete(sessionId)
  }

  createGoalForSession(input: {
    readonly sessionId: string
    readonly text: string
    readonly locale: Locale
    readonly intake?: Partial<Record<IntakeField, string>>
  }): Promise<GoalView> {
    return this.withWrite(async () => {
      if (!SAFE_KEY.test(input.sessionId)) throw new StoreError('invalid-input', 'sessionId must match per-record safe key pattern')
      const existing = this.getSessionLink(input.sessionId)
      if (existing !== undefined) {
        throw new StoreError('conflict', `session "${input.sessionId}" is already linked to goal "${existing.goalId}"`)
      }
      const text = input.text.trim()
      if (text.length === 0 || text.length > 300) throw new StoreError('invalid-input', 'goal text must be 1..300 characters')
      const now = new Date().toISOString()
      const goalId = makeId('g')
      const intake: Goal['intake'] = {}
      if (input.intake !== undefined) {
        for (const field of INTAKE_FIELDS) {
          const raw = input.intake[field]?.trim()
          if (raw && raw.length <= 500) intake[field] = { text: raw, source: 'self-report', by: 'learner', at: now }
        }
      }
      const goal = GoalSchema.parse({ v: 1, id: goalId, text, locale: input.locale, createdAt: now, intake, diagnosisEndedByLearner: false })
      const emptyMap = ConceptMapSchema.parse({ v: 1, goalId, rev: 0, concepts: [], edges: [], updatedAt: now })
      const link = SessionLinkSchema.parse({ v: 1, sessionId: input.sessionId, goalId, linkedAt: now })
      try { await this.domain.table('goals').put(goalId, goal); await this.domain.table('maps').put(goalId, emptyMap); await this.domain.table('session_links').put(input.sessionId, link) } catch (error) {
        await Promise.allSettled([this.domain.table('session_links').delete(input.sessionId), this.domain.table('maps').delete(goalId), this.domain.table('goals').delete(goalId)]); throw error
      }
      return this.goalView(goalId)!
    })
  }

  private requireMutableGoal(goalId: string, action: string): Goal {
    const goal = this.getGoal(goalId)
    if (!goal) throw new StoreError('not-found', `goal "${goalId}" not found`)
    if (goal.confirmedBlueprintRev !== undefined) throw new StoreError('phase-error', `cannot ${action} after blueprint is confirmed`)
    return goal
  }

  updateIntake(goalId: string, patch: Partial<Record<IntakeField, string>>, by: 'tutor' | 'learner'): Promise<{ readonly view: GoalView; readonly recorded: readonly IntakeField[] }> {
    return this.withWrite(async () => {
      const goal = this.requireMutableGoal(goalId, 'modify intake')
      const now = new Date().toISOString()
      const nextIntake: Goal['intake'] = { ...goal.intake }
      const recorded: IntakeField[] = []
      for (const field of INTAKE_FIELDS) {
        const raw = patch[field]?.trim()
        if (!raw) continue
        if (raw.length > 500) throw new StoreError('invalid-input', `intake.${field} exceeds 500 characters`)
        nextIntake[field] = { text: raw, source: 'self-report', by, at: now }
        recorded.push(field)
      }
      if (recorded.length === 0) throw new StoreError('invalid-input', 'provide at least one non-empty intake field')
      await this.domain.table('goals').put(goalId, GoalSchema.parse({ ...goal, intake: nextIntake }))
      return { view: this.goalView(goalId)!, recorded }
    })
  }

  applyMapOps(goalId: string, expectedRev: number, ops: readonly MapOp[]): Promise<{ readonly map: ConceptMap; readonly view: GoalView }> {
    return this.withWrite(async () => {
      this.requireMutableGoal(goalId, 'modify the map')
      const now = new Date().toISOString()
      const current = this.getMap(goalId) ?? { v: 1 as const, goalId, rev: 0, concepts: [], edges: [], updatedAt: now }
      if (current.rev !== expectedRev) throw new StoreError('revision-conflict', `expectedRev ${expectedRev} does not match current map rev ${current.rev}`)
      if (ops.length === 0) throw new StoreError('invalid-input', 'ops must contain at least one operation')
      const latest = ops.some(op => op.op === 'archive') ? this.listBlueprints(goalId).at(-1) : undefined
      const nextMap = applyMapOperations(current, ops, now, latest)
      await this.domain.table('maps').put(goalId, nextMap)
      return { map: nextMap, view: this.goalView(goalId)! }
    })
  }

  createProbe(goalId: string, sessionId: string, input: AskInput): Promise<{ readonly probe: Probe; readonly view: GoalView }> {
    return this.withWrite(async () => {
      const view = this.goalView(goalId)
      if (!view) throw new StoreError('not-found', `goal "${goalId}" not found`)
      validateAskAgainstView(view, input)
      const probe = ProbeSchema.parse({
        v: 1, id: makeId('p'), goalId, seq: view.probeCount + 1, sessionId,
        conceptIds: [...input.conceptIds], kind: input.kind, question: input.question.trim(),
        ...(input.options === undefined ? {} : { options: input.options.map((o) => o.trim()) }),
        intent: input.intent.trim(), askedAt: new Date().toISOString(),
      })
      await this.domain.table('probes').put(probe.id, probe)
      return { probe, view: this.goalView(goalId)! }
    })
  }

  recordAnswer(goalId: string, probeId: string, answer: Answer): Promise<{ readonly probe: Probe; readonly view: GoalView }> {
    return this.withWrite(async () => {
      const probe = this.domain.table('probes').get(probeId)
      if (!probe || probe.goalId !== goalId) throw new StoreError('not-found', `probe "${probeId}" not found for goal "${goalId}"`)
      if (probe.answer !== undefined) throw new StoreError('already-answered', `probe "${probeId}" already has a recorded answer`)
      if (this.goalView(goalId)?.phase !== 'diagnosing') throw new StoreError('phase-error', 'cannot answer outside diagnosis')
      const updated = ProbeSchema.parse({ ...probe, answer })
      await this.domain.table('probes').put(probeId, updated)
      return { probe: updated, view: this.goalView(goalId)! }
    })
  }

  recordAnswerForSession(sessionId: string, expectedProbeId: string, answer: Answer): Promise<{ readonly recorded: false } | { readonly recorded: true; readonly goalId: string; readonly probeId: string }> {
    return this.withWrite(async () => {
      const view = this.goalViewForSession(sessionId)
      if (view?.phase !== 'diagnosing' || view.pendingProbe?.id !== expectedProbeId) return { recorded: false }
      const pending = view.pendingProbe
      await this.domain.table('probes').put(pending.id, ProbeSchema.parse({ ...pending, answer }))
      return { recorded: true, goalId: pending.goalId, probeId: pending.id }
    })
  }

  judgeProbe(goalId: string, input: JudgeInput): Promise<{
    readonly probe: Probe
    readonly storedVerdict: Verdict
    readonly selfRateDowngraded: boolean
    readonly choiceDowngraded: boolean
    readonly view: GoalView
  }> {
    return this.withWrite(async () => {
      this.requireMutableGoal(goalId, 'judge a probe')
      const probe = this.domain.table('probes').get(input.probeId)
      if (!probe || probe.goalId !== goalId) throw new StoreError('not-found', `probe "${input.probeId}" not found for goal "${goalId}"`)
      const judgment = prepareJudgment(probe, input, new Date().toISOString())
      const updated = ProbeSchema.parse({ ...probe, judgment })
      await this.domain.table('probes').put(probe.id, updated)
      return {
        probe: updated,
        storedVerdict: judgment.verdict,
        selfRateDowngraded: judgment.verdict === 'claimed',
        choiceDowngraded: judgment.choiceDowngraded === true,
        view: this.goalView(goalId)!,
      }
    })
  }

  endDiagnosisByLearner(goalId: string): Promise<GoalView> {
    return this.withWrite(async () => {
      const view = this.goalView(goalId)
      if (!view) throw new StoreError('not-found', `goal "${goalId}" not found`)
      await this.domain.table('goals').put(goalId, prepareDiagnosisEnd(view))
      return this.goalView(goalId)!
    })
  }

  createBlueprint(goalId: string, input: CreateBlueprintInput | TutorBlueprintAttempt): Promise<GoalView> {
    return this.writeBlueprint(goalId, input)
  }

  editBlueprintByLearner(goalId: string, input: EditBlueprintInput): Promise<GoalView> {
    return this.writeBlueprint(goalId, input)
  }

  private writeBlueprint(goalId: string, input: CreateBlueprintInput | EditBlueprintInput | TutorBlueprintAttempt): Promise<GoalView> {
    return this.withWrite(async () => {
      const view = this.goalView(goalId)
      if (!view) throw new StoreError('not-found', `goal "${goalId}" not found`)
      const record = prepareBlueprint(view, input, new Date().toISOString())
      await this.domain.table('blueprints').put(blueprintKey(goalId, record.rev), record)
      return this.goalView(goalId)!
    })
  }

  confirmBlueprint(goalId: string, rev: number): Promise<GoalView> {
    return this.withWrite(async () => {
      const view = this.goalView(goalId)
      if (!view) throw new StoreError('not-found', `goal "${goalId}" not found`)
      checkBlueprintRevision(view, rev, false)
      await this.domain.table('goals').put(goalId, GoalSchema.parse({ ...view.goal, confirmedBlueprintRev: rev }))
      return this.goalView(goalId)!
    })
  }
}

export async function openDtutorStore(facility: DomainFacility): Promise<DtutorStore> {
  return new DtutorStore(await facility.open(dtutorDomain))
}
