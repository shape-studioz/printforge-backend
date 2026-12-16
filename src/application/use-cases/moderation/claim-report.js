/**
 * "I'm looking at this one."
 *
 * Conditional on the report still being open, so two moderators opening the same row
 * cannot both believe it is theirs — the second one is told, and goes to the next.
 */
import { ConflictError, NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { moderationMapper } from '../../mappers/index.js';

export function makeClaimReport({ reportRepository }) {
  return withDomainErrors(async function claimReport({ reportId, moderator }) {
    const existing = await reportRepository.findById(reportId);
    if (!existing) throw new NotFoundError('Report');

    const claimed = await reportRepository.claim({ reportId, moderatorId: moderator.id });
    if (!claimed) {
      throw new ConflictError('Someone else picked that one up.', 'REPORT_ALREADY_CLAIMED');
    }

    return moderationMapper.toModeratorReport(await reportRepository.findById(reportId));
  });
}
