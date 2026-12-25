/**
 * The vocabularies that describe a person.
 *
 * These are the wire format and the stored format at once: one spelling, everywhere.
 * The Android app currently has two — `AccountOptions.technologies` says
 * "FDM / Resin / SLA / SLS" while the `Technology` enum says `FFF | Resin` — which is
 * how a machine ends up unmatched against the material list. Display labels are a
 * client concern and never travel.
 */

export const UserRole = Object.freeze({
  USER: 'user',
  MODERATOR: 'moderator',
  ADMIN: 'admin',
});

export const UserStatus = Object.freeze({
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  DELETED: 'deleted',
});

/** From the Role screen: someone who owns a machine, or someone browsing before buying. */
export const UserType = Object.freeze({
  OWNER: 'owner',
  EXPLORER: 'explorer',
});

export const ExperienceLevel = Object.freeze({
  BEGINNER: 'beginner',
  INTERMEDIATE: 'intermediate',
  ADVANCED: 'advanced',
  PROFESSIONAL: 'professional',
});

export const Gender = Object.freeze({
  MALE: 'male',
  FEMALE: 'female',
  OTHER: 'other',
  PREFER_NOT_TO_SAY: 'prefer_not_to_say',
});

/**
 * How recently someone must have used the app to count as online, and how often their
 * `last_seen_at` is written. The gap between the two keeps an active person from
 * flickering offline between writes.
 */
export const ONLINE_WINDOW_SECONDS = 120;
export const LAST_SEEN_WRITE_SECONDS = 30;

export const USER_ROLES = Object.values(UserRole);
export const USER_STATUSES = Object.values(UserStatus);
export const USER_TYPES = Object.values(UserType);
export const EXPERIENCE_LEVELS = Object.values(ExperienceLevel);
export const GENDERS = Object.values(Gender);
