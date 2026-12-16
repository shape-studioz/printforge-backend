/**
 * Request shapes for `/v1/auth`. zod, at the edge, answering one question only: **is
 * this a well-formed HTTP request?**
 *
 * Whether the person may do the thing is the use case's question, and whether the
 * result is a valid thing in our world is the entity's. A rule that lives only here is
 * a rule a cron job or a queue consumer walks straight past — which is why the password
 * policy is here (it is about the submitted string) and the onboarding rules are not.
 *
 * Password policy is length-first (12+) rather than a character-class gauntlet: NIST
 * dropped composition rules because they push people towards `Password1!` and nothing
 * else. Length, and a block on the obvious ones, does more.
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

export const refreshBody = z.object({ refreshToken: z.string().min(16) });
export const logoutBody = z.object({ refreshToken: z.string().min(16).optional() });
export const forgotPasswordBody = z.object({ email: emailField });
export const resetPasswordBody = z.object({ token: z.string().min(16), password: passwordField });
export const verifyEmailBody = z.object({ token: z.string().min(16) });
export const changePasswordBody = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordField,
});
