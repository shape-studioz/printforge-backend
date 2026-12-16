/** Request shapes for `/v1/tools`. */
import { z } from 'zod';
import { PRINT_RESULTS, SPOOL_FILTERS } from '../../../../domain/constants/tools.js';

const cursor = z.string().trim().min(1).max(512).optional();
const money = z.coerce.number().min(0).max(1_000_000);
const grams = z.coerce.number().min(0).max(100_000);
const currency = z.string().trim().length(3).regex(/^[A-Za-z]{3}$/).transform((v) => v.toUpperCase());

export const logIdParam = z.object({ logId: z.uuid() });
export const spoolIdParam = z.object({ spoolId: z.uuid() });

const printLogShape = {
  title: z.string().trim().min(1).max(200),
  notes: z.string().trim().max(8000).default(''),
  result: z.enum(PRINT_RESULTS).default('success'),
  failureReason: z.string().trim().max(500).nullish(),
  printerRowId: z.uuid().nullish(),
  materialId: z.string().trim().max(60).nullish(),
  spoolId: z.uuid().nullish(),
  postId: z.uuid().nullish(),
  printRequestId: z.uuid().nullish(),
  durationMinutes: z.coerce.number().int().min(0).max(100_000).nullish(),
  weightGrams: grams.nullish(),
  layerHeightMm: z.coerce.number().min(0.01).max(2).nullish(),
  nozzleMm: z.coerce.number().min(0.1).max(2).nullish(),
  materialCost: money.optional(),
  electricityCost: money.optional(),
  otherCost: money.optional(),
  currency: currency.optional(),
  printedAt: z.coerce.date().optional(),
};

export const createLogBody = z.object({
  ...printLogShape,
  /** Off for a print whose filament was already accounted for by hand. */
  deductFromSpool: z.boolean().default(true),
});

export const updateLogBody = z
  .object(
    Object.fromEntries(
      Object.entries(printLogShape).map(([key, schema]) => [
        key,
        key === 'title' || key === 'notes' || key === 'result' ? schema.optional() : schema,
      ]),
    ),
  )
  .refine((b) => Object.keys(b).length > 0, 'Say what to change.');

export const listLogsQuery = z.object({
  result: z.enum(PRINT_RESULTS).optional(),
  printerRowId: z.uuid().optional(),
  spoolId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor,
});

export const summaryQuery = z.object({
  days: z.coerce.number().int().min(1).max(3650).optional(),
});

const spoolShape = {
  materialId: z.string().trim().max(60).nullish(),
  brand: z.string().trim().max(80).nullish(),
  colorName: z.string().trim().max(60).nullish(),
  colorHex: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).nullish(),
  diameterMm: z.coerce.number().min(0.5).max(5).default(1.75),
  cost: money.nullish(),
  currency: currency.optional(),
  purchasedAt: z.coerce.date().nullish(),
  openedAt: z.coerce.date().nullish(),
  notes: z.string().trim().max(2000).default(''),
};

export const createSpoolBody = z.object({
  ...spoolShape,
  totalGrams: z.coerce.number().min(1).max(100_000),
  /** Only for a spool added part-used; a new one starts full. */
  remainingGrams: grams.optional(),
});

export const updateSpoolBody = z
  .object({
    ...Object.fromEntries(
      Object.entries(spoolShape).map(([key, schema]) => [
        key,
        key === 'diameterMm' || key === 'notes' ? schema.optional() : schema,
      ]),
    ),
    totalGrams: z.coerce.number().min(1).max(100_000).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, 'Say what to change.');

export const listSpoolsQuery = z.object({
  filter: z.enum(SPOOL_FILTERS).default('all'),
  materialId: z.string().trim().max(60).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor,
});

export const finishedBody = z.object({ finished: z.boolean() });

export const usageBody = z.object({
  /** Negative puts filament back: a correction is a row, never an edit. */
  grams: z.coerce.number().min(-100_000).max(100_000).refine((v) => v !== 0, 'Say how many grams.'),
  printLogId: z.uuid().nullish(),
  note: z.string().trim().max(500).default(''),
});

export const usageQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor,
});

export const costDefaultsBody = z
  .object({
    electricityPerKwh: money.optional(),
    printerWatts: z.coerce.number().int().min(0).max(10_000).optional(),
    machineHourly: money.optional(),
    labourHourly: money.optional(),
    failureMarginPercent: z.coerce.number().int().min(0).max(100).optional(),
    currency: currency.optional(),
  })
  .refine((b) => Object.keys(b).length > 0, 'Say what to change.');

export const estimateQuery = z.object({
  grams: grams.default(0),
  durationMinutes: z.coerce.number().int().min(0).max(100_000).default(0),
  spoolId: z.uuid().optional(),
  pricePerKg: money.optional(),
  currency: currency.optional(),
});
