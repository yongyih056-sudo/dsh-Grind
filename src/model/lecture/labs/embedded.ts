import type {Collection} from './definitions.js'
import {timer} from './embedded-pwm.js'
import {output} from './embedded-gpio.js'
import {interrupt} from './embedded-irq.js'

export const models:Collection={pwm:timer,gpio:output,irq:interrupt}
