import { timer } from './embedded-pwm.js';
import { output } from './embedded-gpio.js';
import { interrupt } from './embedded-irq.js';
export const models = { pwm: timer, gpio: output, irq: interrupt };
//# sourceMappingURL=embedded.js.map