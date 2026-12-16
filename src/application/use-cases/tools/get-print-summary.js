/**
 * The numbers across a window: how much printed, how much failed, what it cost.
 *
 * The window is days back from now rather than a pair of dates, because every screen
 * that asks for this asks it as "last 30 days", and a server that computes the boundary
 * is a server where two clients in two time zones agree.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { toolsMapper } from '../../mappers/index.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function makeGetPrintSummary({ printLogRepository, clock }) {
  return withDomainErrors(async function getPrintSummary({ userId, days = null }) {
    const since = days ? new Date(clock.now().getTime() - Number(days) * DAY_MS) : null;
    const [totals, byPrinter] = await Promise.all([
      printLogRepository.summary({ userId, since }),
      printLogRepository.byPrinter({ userId, since }),
    ]);
    return { since, days: days ?? null, ...toolsMapper.toApiSummary(totals, byPrinter) };
  });
}
