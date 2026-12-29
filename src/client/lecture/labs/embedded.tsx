import type {ComponentType} from 'react'
import type {SceneProps} from './paper.js'
import {Pwm} from './embedded-pwm.js'
import {Gpio} from './embedded-gpio.js'
import {Irq} from './embedded-irq.js'

export const views:Record<string,ComponentType<SceneProps>>={pwm:Pwm,gpio:Gpio,irq:Irq}
