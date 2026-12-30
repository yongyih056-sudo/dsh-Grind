/** 日子的边界：跨月、跨年、闰年、删除保留期、回顾的「今天/明天/第 7 天」都按日历算，不差一天。 */
import { describe, expect, it } from 'vitest'

import { dayDate, dayNumber, localDay } from '../src/model/course/types.js'
import { daysKept, KEEP_DAYS } from '../src/model/kept.js'
import { comingUp, dueToday, GAPS, turnAfter } from '../src/model/recall.js'
import type { Planned } from '../src/model/recall.js'

describe('日子怎么算', () => {
  it('跨闰日、跨月、跨年都按日历走', () => {
    expect([dayDate('2024-02-28', 1), dayDate('2024-02-28', 2), dayDate('2024-02-28', 3)]).toEqual(['2024-02-28', '2024-02-29', '2024-03-01'])
    expect([dayDate('2026-02-28', 1), dayDate('2026-02-28', 2)]).toEqual(['2026-02-28', '2026-03-01'])
    expect([dayDate('2026-12-31', 1), dayDate('2026-12-31', 2), dayDate('2027-01-01', 0)]).toEqual(['2026-12-31', '2027-01-01', '2026-12-31'])
    expect([dayDate('2026-01-31', 29), dayDate('2026-01-31', 30)]).toEqual(['2026-02-28', '2026-03-01'])
  })
  it('dayDate 和 dayNumber 来回算 800 天都不差', () => {
    for (let day = 1; day <= 800; day += 1) expect(dayNumber('2026-12-24', dayDate('2026-12-24', day))).toBe(day)
    // 跨夏令时切换的日子也整天整数（按 UTC 解析，不受本地时区影响）
    expect(dayNumber('2026-03-01', '2026-03-31')).toBe(31)
    expect(dayNumber('2026-10-25', '2026-11-02')).toBe(9)
  })
  it('localDay 取本机的年月日，零补齐；午夜前后各是各的一天', () => {
    expect(localDay(new Date(2026, 0, 5, 0, 0, 0))).toBe('2026-01-05')
    expect(localDay(new Date(2026, 11, 31, 23, 59, 59, 999))).toBe('2026-12-31')
    expect(localDay(new Date(2027, 0, 1, 0, 0, 0))).toBe('2027-01-01')
    expect(localDay(new Date(2026, 8, 9, 12))).toBe('2026-09-09')
  })
})

describe('删掉的留多久', () => {
  const now = Date.parse('2026-12-30T00:00:00Z')
  const ago = (days: number): string => new Date(now - days * 86_400_000).toISOString()
  it('刚删是满 30 天，第 30 天整到点，之后一直是 0', () => {
    expect(daysKept(ago(0), now)).toBe(KEEP_DAYS)
    expect(daysKept(ago(29), now)).toBe(1)
    expect(daysKept(ago(29.999), now)).toBe(1)
    expect(daysKept(ago(30), now)).toBe(0)
    expect(daysKept(ago(31), now)).toBe(0)
  })
  it('时间读不懂的当刚删，宁可多留', () => {
    expect(daysKept('not a date', now)).toBe(KEEP_DAYS)
  })
})

describe('回顾的日期边界', () => {
  const today = '2026-12-30'
  const card = (id: string, due: string | null, right = true): Planned => ({ id, due, step: 1, right, index: 0, quiz: { sessionId: 'a' } as never })
  it('答错的明天再来；答对按档隔 3、7、14、30 天；第五轮答对不再问', () => {
    expect(turnAfter(0, false, today)).toEqual({ step: 0, right: false, due: '2026-12-31' })
    expect(GAPS.map((_, i) => turnAfter(i, true, today).due)).toEqual(['2027-01-02', '2027-01-06', '2027-01-13', '2027-01-29', null])
    expect(turnAfter(5, true, today).due).toBeNull()
  })
  it('今天该问的包含今天、不包含明天；未来七天含第 7 天、不含第 8 天', () => {
    const planned = [card('a', '2026-12-29'), card('b', '2026-12-30'), card('c', '2026-12-31'), card('d', '2027-01-06'), card('e', '2027-01-07'), card('f', null)]
    expect(dueToday(planned, today).map(({ id }) => id)).toEqual(['a', 'b'])
    expect(comingUp(planned, today).map(({ date, count }) => [date, count])).toEqual([['2026-12-31', 1], ['2027-01-06', 1]])
  })
  it('同一天到期的，答错的排在前面', () => {
    const planned = [card('a', today, true), card('b', today, false), card('c', '2026-12-28', true)]
    expect(dueToday(planned, today).map(({ id }) => id)).toEqual(['b', 'c', 'a'])
  })
})
