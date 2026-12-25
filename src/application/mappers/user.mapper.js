/**
 * The anti-corruption layer for people.
 *
 * Three directions, and they are deliberately separate functions:
 *
 *   toDomain(row)       a database row → a `User` entity, so rules can be asked
 *   toApi…(row)         a database row → the JSON the app parses
 *   toPersistence(…)    domain words → the column names the adapter writes
 *
 * This is the only place in the application layer that knows a column is called
 * `display_name`. A use case never sees snake_case, and the domain never sees a row.
 */
import { makeUser } from '../../domain/entities/user.entity.js';
import { makeOwnedPrinter } from '../../domain/entities/owned-printer.entity.js';

/** Row → entity. Used when a use case needs to *ask* the domain something. */
export function toDomainUser(row, { ownedPrinters = [], materialIds = [], interests = [] } = {}) {
  if (!row) return null;
  return makeUser({
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    username: row.username,
    bio: row.bio ?? '',
    photoUrl: row.photo_url ?? null,
    photoMediaId: row.photo_media_id ?? null,
    mobile: row.mobile ?? null,
    location: row.location ?? '',
    gender: row.gender ?? null,
    userType: row.user_type ?? null,
    experience: row.experience_level ?? null,
    role: row.role,
    status: row.status,
    emailVerifiedAt: row.email_verified_at ?? null,
    onboardingStep: row.onboarding_step,
    onboardingCompletedAt: row.onboarding_completed_at ?? null,
    // A row read without the credential columns must not look credential-less, or the
    // entity would reject a perfectly good account. `has_password` is computed in SQL.
    hasPassword: row.has_password ?? Boolean(row.password_hash),
    hasGoogleIdentity: row.has_google_identity ?? Boolean(row.google_sub),
    ownedPrinters,
    materialIds,
    interests,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
  });
}

export function toDomainOwnedPrinter(row) {
  return makeOwnedPrinter({
    id: row.id,
    printerId: row.printer_id,
    displayName: row.display_name ?? null,
    brand: row.brand,
    model: row.model,
    technology: row.tech,
    lifecycle: row.lifecycle ?? null,
    nozzleMm: row.nozzle_mm ?? null,
    quantity: row.quantity,
    position: row.position ?? 0,
  });
}

/**
 * The public shape of a user on the auth endpoints.
 *
 * `password_hash`, `google_sub` and `status` never appear here — this function is the
 * only thing that builds a user payload, so there is one place to check that a secret
 * has not leaked into a response.
 */
export function toApiUser(row) {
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
    role: row.role,
    emailVerified: Boolean(row.email_verified_at),
    onboarding: {
      step: row.onboarding_step,
      completed: Boolean(row.onboarding_completed_at),
    },
    createdAt: row.created_at,
  };
}

function toApiStats(row) {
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
export function toApiOwnProfile(row) {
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
    isPrivate: Boolean(row.is_private),
    emailVerified: Boolean(row.email_verified_at),
    onboarding: { step: row.onboarding_step, completed: Boolean(row.onboarding_completed_at) },
    stats: toApiStats(row),
    printers: row.printers ?? [],
    materials: row.materials ?? [],
    interests: row.interests ?? [],
    createdAt: row.created_at,
  };
}

/**
 * What anyone else sees. No email, no mobile, no onboarding state.
 *
 * `canView` is false for a private account the viewer does not follow. They still get the
 * name, photo, bio and counts, which is what it takes to decide whether to ask to follow.
 */
export function toApiPublicProfile(row, { canView = true } = {}) {
  if (!row) return null;
  return {
    id: row.id,
    displayName: row.display_name,
    username: row.username,
    bio: row.bio ?? '',
    photoUrl: row.photo_url,
    location: canView ? (row.location ?? '') : '',
    userType: row.user_type,
    experience: row.experience_level,
    isPrivate: Boolean(row.is_private),
    stats: toApiStats(row),
    printers: canView ? (row.printers ?? []) : [],
    joinedAt: row.created_at,
    viewer: {
      isSelf: Boolean(row.is_self),
      following: Boolean(row.viewer_following),
      requested: Boolean(row.viewer_requested),
      blocked: Boolean(row.viewer_blocked),
      canView,
    },
  };
}

export function toApiOwnedPrinter(row) {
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

export function toApiUserMaterial(row) {
  return {
    id: row.id,
    name: row.name,
    technology: row.technology,
    category: row.category,
    isAbrasive: row.is_abrasive,
    needsEnclosure: row.needs_enclosure,
  };
}

export function toApiStatsRow(row) {
  return {
    questions: row.questions,
    answers: row.answers,
    showcases: row.showcases,
    accepted: row.accepted,
    prints: row.prints,
    followers: row.followers,
    following: row.following,
  };
}

export function toApiOnboarding(row) {
  return { step: row.onboarding_step, completed: Boolean(row.onboarding_completed_at) };
}

export function toApiSession(row) {
  return {
    id: row.id,
    deviceName: row.device_name,
    userAgent: row.user_agent,
    appVersion: row.app_version,
    lastUsedAt: row.last_used_at,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

/**
 * A person in a list — followers, following, people search.
 *
 * Smaller than a profile on purpose: a followers list is a hundred rows of avatar,
 * name and a follow button, and sending each one's bio and machines would make the
 * screen slower than the profile it links to.
 */
export function toApiUserCard(row, { viewerId = null } = {}) {
  if (!row) return null;
  return {
    id: row.id,
    displayName: row.display_name,
    username: row.username,
    photoUrl: row.photo_url ?? null,
    bio: row.bio ?? '',
    userType: row.user_type ?? null,
    experience: row.experience_level ?? null,
    isPrivate: Boolean(row.is_private),
    stats: { followers: row.stat_followers ?? 0, posts: row.stat_posts ?? 0 },
    viewer: {
      following: Boolean(row.viewer_following),
      requested: Boolean(row.viewer_requested),
      isSelf: Boolean(viewerId) && row.id === viewerId,
    },
  };
}
