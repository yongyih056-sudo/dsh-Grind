import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { runs } from './run.js'
import { LecturePlayer } from '../../src/client/lecture/player.js'
import { stoppedAt } from '../../src/client/lecture/playing.js'
import type { SpeakOptions, Voice } from '../../src/client/lecture/voice.js'
import type { Segment, Step } from '../../src/model/lecture/types.js'

const RUN = { numRuns: runs(120), seed: 20261228 }

class FakeVoice implements Voice {
  silent = false
  now: SpeakOptions | undefined
  text = ''
  speak(text: string, options: SpeakOptions): () => void {
    this.now = options
    this.text = text
    return () => { if (this.now === options) this.now = undefined }
  }
}

describe('pause/resume keeps the spoken position (historical bug 6f249ac)', () => {
  it('resumes at the reported character, and rate changes keep that position', async () => {
    // Chinese text has no ASCII word boundary for stoppedAt to back up to, so
    // the expected resume position is unambiguous for any progress point.
    const chinese = fc.array(
      fc.constantFrom('甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸', '子', '丑', '寅', '卯'),
      { minLength: 4, maxLength: 12 },
    ).map((chars) => `${chars.join('')}。`)
    await fc.assert(fc.property(
      chinese,
      fc.integer({ min: 0, max: 1_000_000 }),
      fc.integer({ min: 0, max: 1_000_000 }),
      fc.double({ min: 0.5, max: 2, noNaN: true, noDefaultInfinity: true }),
      (say, rawFirst, rawSecond, rate) => {
        const step: Step = { say }
        const segment: Segment = {
          v: 1, id: 's1', sessionId: 'property', seq: 1, kind: 'lesson', title: 'property',
          steps: [step], last: true, createdAt: '',
        }
        const player = new LecturePlayer()
        const voice = new FakeVoice()
        player.setVoice(voice)
        player.load([segment])
        player.play()
        expect(voice.now).toBeDefined()
        const spoken = voice.text
        const lastSpoken = spoken.length - 2 // ignore the final full stop
        expect(lastSpoken).toBeGreaterThan(1)
        const first = 1 + (rawFirst % lastSpoken)
        voice.now!.onStart()
        voice.now!.onProgress(first)
        const pausedAt = player.getView().active

        player.pause()
        player.play()
        expect(voice.now).toBeDefined()
        expect(player.getView().active).toBe(pausedAt)
        expect(voice.now!.from).toBe(first)
        expect(voice.now!.from).toBeGreaterThan(0)

        // Speech progress only moves forward from the position it resumed at.
        const second = first + (rawSecond % (lastSpoken - first + 1))
        voice.now!.onStart()
        voice.now!.onProgress(second)
        player.setRate(rate)
        expect(voice.now).toBeDefined()
        expect(voice.now!.from).toBe(second)
        expect(voice.now!.from).toBe(stoppedAt(spoken, second, 0, rate))
        expect(voice.now!.rate).toBe(rate)
        player.dispose()
        return true
      },
    ), RUN)
  })
})
