/**
 * Tools rows → the API.
 *
 * Money leaves here in whole units, the way the money value object defines it, so the
 * app never divides by a hundred and never has to guess a currency.
 */
import { toApiMoney } from '../../domain/value-objects/money.js';

export function toApiPrintLog(row) {
  if (!row) return null;
  const currency = row.currency ?? 'USD';
  const total =
    Number(row.material_cost_cents ?? 0) +
    Number(row.electricity_cost_cents ?? 0) +
    Number(row.other_cost_cents ?? 0);

  return {
    id: row.id,
    title: row.title,
    notes: row.notes ?? '',
    result: row.result,
    failureReason: row.failure_reason ?? null,
    durationMinutes: row.duration_minutes ?? null,
    weightGrams: row.weight_grams ?? null,
    layerHeightMm: row.layer_height_mm ?? null,
    nozzleMm: row.nozzle_mm ?? null,
    printer: row.printer_row_id
      ? {
          id: row.printer_row_id,
          brand: row.printer_brand ?? null,
          model: row.printer_model ?? null,
        }
      : null,
    material: row.material_id ? { id: row.material_id, name: row.material_name ?? null } : null,
    spool: row.spool_id
      ? {
          id: row.spool_id,
          brand: row.spool_brand ?? null,
          colorName: row.spool_color_name ?? null,
          colorHex: row.spool_color_hex ?? null,
        }
      : null,
    postId: row.post_id ?? null,
    printRequestId: row.print_request_id ?? null,
    cost: {
      material: toApiMoney(row.material_cost_cents ?? 0, currency),
      electricity: toApiMoney(row.electricity_cost_cents ?? 0, currency),
      other: toApiMoney(row.other_cost_cents ?? 0, currency),
      total: toApiMoney(total, currency),
    },
    printedAt: row.printed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toApiSummary(row, byPrinter = []) {
  const currency = row?.currency ?? 'USD';
  const total = Number(row?.total ?? 0);
  const failures = Number(row?.failures ?? 0);

  return {
    total,
    successes: Number(row?.successes ?? 0),
    failures,
    cancelled: Number(row?.cancelled ?? 0),
    // A rate out of zero prints is not 0% — it is nothing, and the card should say so.
    failureRatePercent: total > 0 ? Math.round((failures / total) * 100) : null,
    totalMinutes: Number(row?.total_minutes ?? 0),
    totalGrams: Number(row?.total_grams ?? 0),
    cost: {
      material: toApiMoney(row?.material_cost_cents ?? 0, currency),
      electricity: toApiMoney(row?.electricity_cost_cents ?? 0, currency),
      other: toApiMoney(row?.other_cost_cents ?? 0, currency),
      total: toApiMoney(row?.total_cost_cents ?? 0, currency),
    },
    byPrinter: byPrinter.map((p) => {
      const printerTotal = Number(p.total ?? 0);
      const printerFailures = Number(p.failures ?? 0);
      return {
        printerId: p.printer_row_id ?? null,
        brand: p.printer_brand ?? null,
        model: p.printer_model ?? null,
        displayName: p.printer_display_name ?? null,
        total: printerTotal,
        failures: printerFailures,
        failureRatePercent: printerTotal > 0 ? Math.round((printerFailures / printerTotal) * 100) : null,
        totalMinutes: Number(p.total_minutes ?? 0),
      };
    }),
  };
}

export function toApiSpool(row) {
  if (!row) return null;
  const total = Number(row.total_grams ?? 0);
  const remaining = Number(row.remaining_grams ?? 0);
  const costCents = row.cost_cents ?? null;

  return {
    id: row.id,
    material: row.material_id ? { id: row.material_id, name: row.material_name ?? null } : null,
    brand: row.brand ?? null,
    colorName: row.color_name ?? null,
    colorHex: row.color_hex ?? null,
    diameterMm: row.diameter_mm ?? null,
    totalGrams: total,
    remainingGrams: remaining,
    usedGrams: Math.max(0, total - remaining),
    percentRemaining: total > 0 ? Math.round((remaining / total) * 100) : 0,
    cost: toApiMoney(costCents, row.currency),
    costPerKg: costCents != null && total > 0
      ? toApiMoney(Math.round((Number(costCents) / total) * 1000), row.currency)
      : null,
    purchasedAt: row.purchased_at ?? null,
    openedAt: row.opened_at ?? null,
    finishedAt: row.finished_at ?? null,
    isFinished: remaining <= 0 || Boolean(row.finished_at),
    notes: row.notes ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toApiUsage(row) {
  if (!row) return null;
  return {
    id: row.id,
    spoolId: row.spool_id,
    grams: Number(row.grams),
    note: row.note ?? '',
    printLog: row.print_log_id ? { id: row.print_log_id, title: row.print_log_title ?? null } : null,
    createdAt: row.created_at,
  };
}

export function toApiCostDefaults(row, currency = 'USD') {
  return {
    electricityPerKwh: toApiMoney(row.electricity_per_kwh_cents, row.currency ?? currency),
    printerWatts: Number(row.printer_watts),
    machineHourly: toApiMoney(row.machine_hourly_cents, row.currency ?? currency),
    labourHourly: toApiMoney(row.labour_hourly_cents, row.currency ?? currency),
    failureMarginPercent: Number(row.failure_margin_percent),
    currency: row.currency ?? currency,
    updatedAt: row.updated_at ?? null,
  };
}

/** The in-code fallbacks, shaped like a row so one mapper serves both. */
export function defaultsRow(defaults) {
  return {
    electricity_per_kwh_cents: defaults.electricityPerKwhCents,
    printer_watts: defaults.printerWatts,
    machine_hourly_cents: defaults.machineHourlyCents,
    labour_hourly_cents: defaults.labourHourlyCents,
    failure_margin_percent: defaults.failureMarginPercent,
    currency: defaults.currency,
    updated_at: null,
  };
}

export function toApiEstimate(estimate) {
  return {
    material: toApiMoney(estimate.materialCostCents, estimate.currency),
    electricity: toApiMoney(estimate.electricityCostCents, estimate.currency),
    other: toApiMoney(estimate.otherCostCents, estimate.currency),
    failureMargin: toApiMoney(estimate.failureMarginCents, estimate.currency),
    total: toApiMoney(estimate.totalCostCents, estimate.currency),
    currency: estimate.currency,
  };
}
