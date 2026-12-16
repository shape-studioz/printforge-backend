/**
 * The current time, injected.
 *
 * Reading `new Date()` inside a use case makes "this token expires in one second"
 * untestable without waiting a second. With a clock port a test moves time instead.
 */
import { definePort } from '../repositories/define-port.js';

export const ClockServicePort = definePort('ClockService', ['now', 'inSeconds', 'inMilliseconds']);
