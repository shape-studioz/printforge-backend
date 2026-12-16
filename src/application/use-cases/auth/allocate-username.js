/**
 * Turns a display name into a handle nobody else has.
 *
 * The seed and the suffixing rule are the domain's (`value-objects/username.js`); what
 * belongs here is the part that needs the database: trying candidates until one is
 * free. The unique constraint is still the real guard — this only avoids losing a
 * signup to a collision.
 */
import { deriveUsernameSeed, suffixUsername } from '../../../domain/value-objects/username.js';

const MAX_ATTEMPTS = 12;

export function makeAllocateUsername({ userRepository }) {
  return async function allocateUsername({ displayName, email }) {
    const seed = deriveUsernameSeed(displayName, email);

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const candidate = suffixUsername(seed, attempt);
      if (!(await userRepository.isUsernameTaken(candidate))) return candidate;
    }

    // Astronomically unlikely, and still deterministic rather than a thrown error:
    // failing a signup because twelve handles were taken would be absurd.
    return `maker${Date.now().toString(36)}`.slice(0, 30);
  };
}
