/** The tools group's composition root. */
import { makeCreatePrintLog } from './create-print-log.js';
import { makeUpdatePrintLog } from './update-print-log.js';
import { makeDeletePrintLog } from './delete-print-log.js';
import { makeGetPrintLog } from './get-print-log.js';
import { makeListPrintLogs } from './list-print-logs.js';
import { makeGetPrintSummary } from './get-print-summary.js';
import { makeCreateSpool } from './create-spool.js';
import { makeUpdateSpool } from './update-spool.js';
import { makeDeleteSpool } from './delete-spool.js';
import { makeGetSpool } from './get-spool.js';
import { makeListSpools } from './list-spools.js';
import { makeSetSpoolFinished } from './set-spool-finished.js';
import { makeRecordSpoolUsage } from './record-spool-usage.js';
import { makeListSpoolUsage } from './list-spool-usage.js';
import { makeGetCostDefaults, makeUpdateCostDefaults } from './cost-defaults.js';
import { makeEstimatePrintCost } from './estimate-print-cost.js';

export function makeToolUseCases({
  printLogRepository,
  spoolRepository,
  costDefaultsRepository,
  transaction,
  clock,
  logger,
}) {
  return {
    createPrintLog: makeCreatePrintLog({
      printLogRepository,
      spoolRepository,
      costDefaultsRepository,
      transaction,
      logger,
    }),
    updatePrintLog: makeUpdatePrintLog({ printLogRepository }),
    deletePrintLog: makeDeletePrintLog({ printLogRepository }),
    getPrintLog: makeGetPrintLog({ printLogRepository }),
    listPrintLogs: makeListPrintLogs({ printLogRepository }),
    getPrintSummary: makeGetPrintSummary({ printLogRepository, clock }),

    createSpool: makeCreateSpool({ spoolRepository }),
    updateSpool: makeUpdateSpool({ spoolRepository }),
    deleteSpool: makeDeleteSpool({ spoolRepository }),
    getSpool: makeGetSpool({ spoolRepository }),
    listSpools: makeListSpools({ spoolRepository }),
    setSpoolFinished: makeSetSpoolFinished({ spoolRepository }),
    recordSpoolUsage: makeRecordSpoolUsage({ spoolRepository, transaction }),
    listSpoolUsage: makeListSpoolUsage({ spoolRepository }),

    getCostDefaults: makeGetCostDefaults({ costDefaultsRepository }),
    updateCostDefaults: makeUpdateCostDefaults({ costDefaultsRepository }),
    estimatePrintCost: makeEstimatePrintCost({ costDefaultsRepository, spoolRepository }),
  };
}
