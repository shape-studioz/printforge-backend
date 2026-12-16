/**
 * `ClockServicePort` reading the machine's clock.
 *
 * Trivial, and that is the point: because every use case asks the clock rather than
 * calling `new Date()`, a test can swap in a fixed one and assert on "this token
 * expires in one second" without waiting a second.
 */
import { ClockServicePort } from '../../../application/services/clock.service.js';

export function makeSystemClockService() {
  return ClockServicePort.assertImplements({
    now: () => new Date(),
    inSeconds: (seconds) => new Date(Date.now() + seconds * 1000),
    inMilliseconds: (ms) => new Date(Date.now() + ms),
  });
}
