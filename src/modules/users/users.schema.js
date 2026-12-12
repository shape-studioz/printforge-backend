/**
 * Request shapes for `/v1/me` and `/v1/users`, and the profile serialisers.
 *
 * The vocabulary here is the one fix the app needs most (see docs/ANDROID-CHANGES.md
 * D4): `AccountOptions.technologies` says "FDM / Resin / SLA / SLS" while the
 * `Technology` enum says `FFF | Resin`, and `MakerMachine.technology` is a free string.
 * The wire format is `FFF | RESIN` and the display label is a client concern.
 */
import { z } from 'zod';
import { usernameField, displayNameField, mobileField } from '../auth/auth.schema.js';

export const ONBOARDING_STEPS = ['tutorial', 'login', 'role', 'basic_info', 'printers', 'filaments', 'interests', 'done'];

export const INTERESTS = [
  'functional_parts', 'miniatures', 'cosplay', 'engineering', 'art', 'prototyping',
  'rc', 'terrain', 'tabletop', 'home_and_garden', 'tools_and_jigs', 'education',
];

export const updateProfileBody = z
  .object({
    displayName: displayNameField.optional(),
    username: usernameField.optional(),
    bio: z.string().trim().max(500).optional(),
    location: z.string().trim().max(120).optional(),
    mobile: mobileField,
    gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).nullish(),
    userType: z.enum(['owner', 'explorer']).optional(),
    experience: z.enum(['beginner', 'intermediate', 'advanced', 'professional']).optional(),
    photoMediaId: z.uuid().nullish(),
  })
  // An empty PATCH is almost always a client bug — a mapper that sent nothing — and
  // answering 200 hides it.
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to change.');

export const onboardingStepBody = z.object({
  step: z.enum(ONBOARDING_STEPS),
});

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

function stats(row) {
  return {
    questions: row.stat_questions ?? 0,
    answers: row.stat_answers ?? 0,
    showcases: row.stat_showcases ?? 0,
    accepted: row.stat_accepted ?? 0,
    prints: row.stat_prints ?? 0,
    followers: row.stat_followers ?? 0,
    following: row.stat_following ?? 0,
  };
}

/** The signed-in person's own profile — includes contact details nobody else sees. */
export function serialiseOwnProfile(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    username: row.username,
    bio: row.bio ?? '',
    photoUrl: row.photo_url,
    mobile: row.mobile,
    location: row.location ?? '',
    gender: row.gender,
    userType: row.user_type,
    experience: row.experience_level,
    emailVerified: Boolean(row.email_verified_at),
    onboarding: { step: row.onboarding_step, completed: Boolean(row.onboarding_completed_at) },
    stats: stats(row),
    printers: row.printers ?? [],
    materials: row.materials ?? [],
    interests: row.interests ?? [],
    createdAt: row.created_at,
  };
}

/** What anyone else sees. No email, no mobile, no onboarding state. */
export function serialisePublicProfile(row, { following = false } = {}) {
  if (!row) return null;
  return {
    id: row.id,
    displayName: row.display_name,
    username: row.username,
    bio: row.bio ?? '',
    photoUrl: row.photo_url,
    location: row.location ?? '',
    userType: row.user_type,
    experience: row.experience_level,
    stats: stats(row),
    printers: row.printers ?? [],
    joinedAt: row.created_at,
    viewer: { isSelf: Boolean(row.is_self), following },
  };
}

export function serialiseOwnedPrinter(row) {
  return {
    id: row.id,
    printerId: row.printer_id,
    displayName: row.display_name ?? `${row.brand} ${row.model}`,
    brand: row.brand,
    model: row.model,
    tech: row.tech,
    lifecycle: row.lifecycle,
    nozzleMm: row.nozzle_mm,
    quantity: row.quantity,
  };
}

export function serialiseMaterialRow(row) {
  return {
    id: row.id,
    name: row.name,
    technology: row.technology,
    category: row.category,
    isAbrasive: row.is_abrasive,
    needsEnclosure: row.needs_enclosure,
  };
}
