/** The moderation group's composition root. */
import { makeCreateReport } from './create-report.js';
import { makeListMyReports } from './list-my-reports.js';
import { makeBlockUser, makeUnblockUser, makeListBlocked } from './block-user.js';
import { makeListReports } from './list-reports.js';
import { makeGetReport } from './get-report.js';
import { makeClaimReport } from './claim-report.js';
import { makeResolveReport } from './resolve-report.js';
import { makeRestoreContent } from './restore-content.js';
import { makeSuspendUser, makeUnsuspendUser } from './suspend-user.js';
import { makeListAuditLogs } from './list-audit-logs.js';
import { makeLiftExpiredSuspensions } from './lift-expired-suspensions.js';

export function makeModerationUseCases({
  reportRepository,
  blockRepository,
  userRepository,
  sessionRepository,
  followRepository,
  auditRepository,
  transaction,
  clock,
  notify,
  logger,
}) {
  return {
    createReport: makeCreateReport({ reportRepository, auditRepository, logger }),
    listMyReports: makeListMyReports({ reportRepository }),

    blockUser: makeBlockUser({
      blockRepository,
      userRepository,
      followRepository,
      auditRepository,
      transaction,
    }),
    unblockUser: makeUnblockUser({ blockRepository, auditRepository }),
    listBlocked: makeListBlocked({ blockRepository }),

    listReports: makeListReports({ reportRepository }),
    getReport: makeGetReport({ reportRepository }),
    claimReport: makeClaimReport({ reportRepository }),
    resolveReport: makeResolveReport({ reportRepository, auditRepository, transaction, notify, logger }),
    restoreContent: makeRestoreContent({ reportRepository, auditRepository }),

    suspendUser: makeSuspendUser({
      userRepository,
      sessionRepository,
      auditRepository,
      transaction,
      clock,
    }),
    unsuspendUser: makeUnsuspendUser({ userRepository, auditRepository }),
    listAuditLogs: makeListAuditLogs({ auditRepository }),
    liftExpiredSuspensions: makeLiftExpiredSuspensions({ userRepository, clock, logger }),
  };
}
