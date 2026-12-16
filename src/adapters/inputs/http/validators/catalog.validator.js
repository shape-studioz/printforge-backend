/** Request shapes for `/v1/catalog`. */
import { z } from 'zod';
import { TECHNOLOGIES } from '../../../../domain/constants/technology.js';

export const technologyEnum = z.enum(TECHNOLOGIES);

export const listPrintersQuery = z.object({
  q: z.string().trim().max(120).optional(),
  brand: z.string().trim().max(80).optional(),
  tech: technologyEnum.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().optional(),
});

export const listMaterialsQuery = z.object({ tech: technologyEnum.optional() });

export const listSymptomsQuery = z.object({
  tech: technologyEnum.optional(),
  grouped: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
});

export const printerIdParam = z.object({ id: z.string().trim().min(1).max(120) });
