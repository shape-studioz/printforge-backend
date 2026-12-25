/**
 * Request shapes for `/v1/me` and `/v1/users`.
 *
 * The enums come from `domain/constants/` rather than being spelled out again here. The
 * vocabulary is the one fix the app needs most (see `docs/ANDROID-CHANGES.md` D4):
 * `AccountOptions.technologies` says "FDM / Resin / SLA / SLS" while the `Technology`
 * enum says `FFF | Resin`, and `MakerMachine.technology` is a free string. One source,
 * one spelling, and the display label stays a client concern.
 */
import { z } from 'zod';
import { usernameField, displayNameField, mobileField } from './auth.validator.js';
import { USER_TYPES, EXPERIENCE_LEVELS, GENDERS } from '../../../../domain/constants/user.js';
import { ONBOARDING_STEPS } from '../../../../domain/constants/onboarding-step.js';
import { INTERESTS } from '../../../../domain/constants/interest.js';

export const updateProfileBody = z
  .object({
    displayName: displayNameField.optional(),
    username: usernameField.optional(),
    bio: z.string().trim().max(500).optional(),
    location: z.string().trim().max(120).optional(),
    mobile: mobileField,
    gender: z.enum(GENDERS).nullish(),
    userType: z.enum(USER_TYPES).optional(),
    experience: z.enum(EXPERIENCE_LEVELS).optional(),
    photoMediaId: z.uuid().nullish(),
    isPrivate: z.boolean().optional(),
  })
  // An empty PATCH is almost always a client bug — a mapper that sent nothing — and
  // answering 200 hides it.
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to change.');

export const onboardingStepBody = z.object({ step: z.enum(ONBOARDING_STEPS) });

export const addPrinterBody = z.object({
  printerId: z.string().trim().min(1).max(120),
  displayName: z.string().trim().max(120).optional(),
  nozzleMm: z.coerce.number().min(0.1).max(2).optional(),
  quantity: z.coerce.number().int().min(1).max(999).default(1),
});

export const updatePrinterBody = z
  .object({
    quantity: z.coerce.number().int().min(1).max(999).optional(),
    nozzleMm: z.coerce.number().min(0.1).max(2).optional(),
    displayName: z.string().trim().max(120).optional(),
  })
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to change.');

export const replaceMaterialsBody = z.object({
  materialIds: z.array(z.string().trim().min(1).max(120)).max(60),
});

export const replaceInterestsBody = z.object({
  interests: z.array(z.enum(INTERESTS)).max(INTERESTS.length),
});

export const rowIdParam = z.object({ rowId: z.uuid() });
export const userIdParam = z.object({ id: z.uuid() });

export const searchUsersQuery = z.object({
  q: z.string().trim().min(1).max(80),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
