/**
 * Edit a logged print.
 *
 * The spool is not re-settled on an edit: the filament already came off, and silently
 * moving grams around because a weight was corrected would make the ledger describe
 * something that never happened. The correction goes on the spool, as its own row.
 */
import { NotFoundError, BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { makePrintLog } from '../../../domain/entities/print-log.entity.js';
import { toolsMapper } from '../../mappers/index.js';

const WHOLE_UNIT_COSTS = {
  materialCost: 'materialCostCents',
  electricityCost: 'electricityCostCents',
  otherCost: 'otherCostCents',
};

export function makeUpdatePrintLog({ printLogRepository }) {
  return withDomainErrors(async function updatePrintLog({ logId, userId, fields }) {
    const existing = await printLogRepository.findById(logId, userId);
    if (!existing) throw new NotFoundError('Print log');

    const merged = makePrintLog({
      userId,
      printerRowId: 'printerRowId' in fields ? fields.printerRowId : existing.printer_row_id,
      materialId: 'materialId' in fields ? fields.materialId : existing.material_id,
      spoolId: 'spoolId' in fields ? fields.spoolId : existing.spool_id,
      postId: 'postId' in fields ? fields.postId : existing.post_id,
      printRequestId: 'printRequestId' in fields ? fields.printRequestId : existing.print_request_id,
      title: fields.title ?? existing.title,
      notes: fields.notes ?? existing.notes,
      result: fields.result ?? existing.result,
      // Changing a failure to a success has to clear the reason, or the row breaks the
      // table's own rule about the two agreeing.
      failureReason:
        'failureReason' in fields
          ? fields.failureReason
          : fields.result && fields.result !== existing.result
            ? null
            : existing.failure_reason,
      durationMinutes: 'durationMinutes' in fields ? fields.durationMinutes : existing.duration_minutes,
      weightGrams: 'weightGrams' in fields ? fields.weightGrams : existing.weight_grams,
      layerHeightMm: 'layerHeightMm' in fields ? fields.layerHeightMm : existing.layer_height_mm,
      nozzleMm: 'nozzleMm' in fields ? fields.nozzleMm : existing.nozzle_mm,
      materialCost: 'materialCost' in fields ? fields.materialCost : undefined,
      electricityCost: 'electricityCost' in fields ? fields.electricityCost : undefined,
      otherCost: 'otherCost' in fields ? fields.otherCost : undefined,
      materialCostCents: 'materialCost' in fields ? undefined : existing.material_cost_cents,
      electricityCostCents: 'electricityCost' in fields ? undefined : existing.electricity_cost_cents,
      otherCostCents: 'otherCost' in fields ? undefined : existing.other_cost_cents,
      currency: fields.currency ?? existing.currency,
      printedAt: fields.printedAt ?? existing.printed_at,
    });

    const patch = {};
    const direct = [
      'printerRowId', 'materialId', 'spoolId', 'postId', 'printRequestId', 'title', 'notes',
      'result', 'failureReason', 'durationMinutes', 'weightGrams', 'layerHeightMm', 'nozzleMm',
      'currency', 'printedAt',
    ];
    for (const key of direct) {
      if (key in fields) patch[key] = merged[key];
    }
    if (fields.result && fields.result !== existing.result) patch.failureReason = merged.failureReason;
    for (const [whole, cents] of Object.entries(WHOLE_UNIT_COSTS)) {
      if (whole in fields) patch[cents] = merged[cents];
    }

    if (!Object.keys(patch).length) throw new BadRequestError('Nothing to change.', 'EMPTY_PATCH');

    await printLogRepository.update(logId, userId, patch);
    return toolsMapper.toApiPrintLog(await printLogRepository.findById(logId, userId));
  });
}
