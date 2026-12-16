/** One report, with everything a moderator needs to decide. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { moderationMapper } from '../../mappers/index.js';

export function makeGetReport({ reportRepository }) {
  return withDomainErrors(async function getReport({ reportId }) {
    const row = await reportRepository.findById(reportId);
    if (!row) throw new NotFoundError('Report');

    const counts = await reportRepository.countByTarget({
      targetType: row.target_type,
      targetId: row.target_id,
    });

    return { ...moderationMapper.toModeratorReport(row), targetReports: counts };
  });
}
