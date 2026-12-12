/**
 * Request shapes for `/v1/auth`, and the one serialiser that decides what a user looks
 * like on the wire.
 *
 * Password policy is length-first (12+) rather than a character-class gauntlet: NIST
 * dropped composition rules because they push people towards `Password1!` and nothing
 * else. Length and a block on the obvious ones does more.
 */
import { z } from 'zod';

export const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(254)
  .pipe(z.email('That does not look like an email address.'));

const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password123', '12345678', '123456789', 'qwertyuiop',
  'printforge', 'letmein123', 'iloveyou', 'admin123', '3dprinting',
]);

export const passwordField = z
  .string()
  .min(12, 'Use at least 12 characters — length beats symbols.')
  .max(200, 'That password is too long.')
  .refine((value) => !COMMON_PASSWORDS.has(value.toLowerCase()), 'That password is too common. Pick another.')
  .refine((value) => value.trim().length > 0, 'A password cannot be only whitespace.');

export const displayNameField = z.string().trim().min(2, 'Enter your name.').max(60);

export const usernameField = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_.]{3,30}$/, 'Usernames are 3–30 characters: letters, numbers, dot or underscore.');

export const mobileField = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s-]{6,19}$/, 'Enter a valid mobile number.')
  .optional();

const deviceFields = {
  deviceName: z.string().trim().max(80).optional(),
  appVersion: z.string().trim().max(40).optional(),
};

export const registerBody = z.object({
  email: emailField,
  password: passwordField,
  displayName: displayNameField,
  username: usernameField.optional(),
  mobile: mobileField,
  ...deviceFields,
});

export const loginBody = z.object({
  email: emailField,
  password: z.string().min(1, 'Enter your password.').max(200),
  ...deviceFields,
});

export const googleBody = z.object({
  idToken: z.string().min(16, 'Missing Google ID token.'),
  ...deviceFields,
});

export const refreshBody = z.object({
  refreshToken: z.string().min(16),
});

export const logoutBody = z.object({
  refreshToken: z.string().min(16).optional(),
});

export const forgotPasswordBody = z.object({
  email: emailField,
});

export const resetPasswordBody = z.object({
  token: z.string().min(16),
  password: passwordField,
});

export const verifyEmailBody = z.object({
  token: z.string().min(16),
});

export const changePasswordBody = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordField,
});

/**
 * The public shape of a user. `password_hash`, `google_sub` and `status` never appear
 * here — this function is the only thing that builds a user payload, so there is one
 * place to check that a secret has not leaked into a response.
 */
export function serialiseUser(row) {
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

export function serialiseSession(row) {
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
