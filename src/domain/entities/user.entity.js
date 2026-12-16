/**
 * A person, and the rules about being one.
 *
 * This is where "is this valid in our world" lives, as opposed to "is this a well-formed
 * HTTP request", which is the validators' job one layer out. The difference matters: a
 * rule that exists only in a zod schema is a rule a cron job, a queue consumer or an
 * admin script walks straight past.
 *
 * The entity is frozen and exposes behaviour, not fields, so nothing downstream can put
 * a user into a state the rules forbid.
 */
import { DomainError, DomainValidationError } from '../errors.js';
import { makeEmail } from '../value-objects/email.js';
import { makeUsername } from '../value-objects/username.js';
import {
  UserRole,
  UserStatus,
  USER_ROLES,
  USER_STATUSES,
  USER_TYPES,
  EXPERIENCE_LEVELS,
  GENDERS,
  UserType,
} from '../constants/user.js';
import { OnboardingStep, isValidStep } from '../constants/onboarding-step.js';

const MAX_BIO = 500;
const MAX_DISPLAY_NAME = 60;
const MIN_DISPLAY_NAME = 2;
const MAX_LOCATION = 120;

export function makeUser({
  id = null,
  email,
  displayName,
  username = null,
  bio = '',
  photoUrl = null,
  photoMediaId = null,
  mobile = null,
  location = '',
  gender = null,
  userType = null,
  experience = null,
  role = UserRole.USER,
  status = UserStatus.ACTIVE,
  emailVerifiedAt = null,
  onboardingStep = OnboardingStep.ROLE,
  onboardingCompletedAt = null,
  hasPassword = false,
  hasGoogleIdentity = false,
  ownedPrinters = [],
  materialIds = [],
  interests = [],
  stats = null,
  createdAt = null,
  updatedAt = null,
} = {}) {
  const issues = [];

  const emailValue = (() => {
    try {
      return makeEmail(email).value;
    } catch (err) {
      issues.push({ field: 'email', message: err.message });
      return null;
    }
  })();

  const name = String(displayName ?? '').trim();
  if (name.length < MIN_DISPLAY_NAME) issues.push({ field: 'displayName', message: 'Enter your name.' });
  if (name.length > MAX_DISPLAY_NAME) issues.push({ field: 'displayName', message: 'That name is too long.' });

  let usernameValue = null;
  if (username !== null && username !== undefined) {
    try {
      usernameValue = makeUsername(username).value;
    } catch (err) {
      issues.push({ field: 'username', message: err.message });
    }
  }

  const bioValue = String(bio ?? '');
  if (bioValue.length > MAX_BIO) issues.push({ field: 'bio', message: `A bio is at most ${MAX_BIO} characters.` });

  const locationValue = String(location ?? '');
  if (locationValue.length > MAX_LOCATION) issues.push({ field: 'location', message: 'That location is too long.' });

  if (!USER_ROLES.includes(role)) issues.push({ field: 'role', message: `Unknown role "${role}".` });
  if (!USER_STATUSES.includes(status)) issues.push({ field: 'status', message: `Unknown status "${status}".` });
  if (userType !== null && !USER_TYPES.includes(userType)) {
    issues.push({ field: 'userType', message: `Unknown user type "${userType}".` });
  }
  if (experience !== null && !EXPERIENCE_LEVELS.includes(experience)) {
    issues.push({ field: 'experience', message: `Unknown experience level "${experience}".` });
  }
  if (gender !== null && !GENDERS.includes(gender)) {
    issues.push({ field: 'gender', message: `Unknown gender "${gender}".` });
  }
  if (!isValidStep(onboardingStep)) {
    issues.push({ field: 'onboardingStep', message: `Unknown onboarding step "${onboardingStep}".` });
  }

  // An account that can neither sign in with a password nor with Google can never be
  // reached again. A deleted row is exempt: deleting deliberately clears both.
  if (status !== UserStatus.DELETED && !hasPassword && !hasGoogleIdentity) {
    issues.push({ field: 'credentials', message: 'An account needs a password or a linked Google identity.' });
  }

  if (issues.length) throw new DomainValidationError(issues);

  const printers = Object.freeze([...ownedPrinters]);
  const materials = Object.freeze([...materialIds]);
  const interestList = Object.freeze([...interests]);

  return Object.freeze({
    id,
    email: emailValue,
    displayName: name,
    username: usernameValue,
    bio: bioValue,
    photoUrl,
    photoMediaId,
    mobile: mobile ? String(mobile).trim() : null,
    location: locationValue,
    gender,
    userType,
    experience,
    role,
    status,
    emailVerifiedAt,
    onboardingStep,
    onboardingCompletedAt,
    ownedPrinters: printers,
    materialIds: materials,
    interests: interestList,
    stats,
    createdAt,
    updatedAt,

    isActive: () => status === UserStatus.ACTIVE,
    isSuspended: () => status === UserStatus.SUSPENDED,
    isDeleted: () => status === UserStatus.DELETED,
    isEmailVerified: () => Boolean(emailVerifiedAt),
    hasFinishedOnboarding: () => Boolean(onboardingCompletedAt),
    isAdmin: () => role === UserRole.ADMIN,
    isModerator: () => role === UserRole.MODERATOR || role === UserRole.ADMIN,

    /** The technologies this person owns — what the filament list is filtered down to. */
    ownedTechnologies: () => [...new Set(printers.map((p) => p.tech).filter(Boolean))],

    /** "Alex Patel" → "Alex", for the Home greeting. */
    firstName: () => name.split(' ')[0],

    /**
     * What is still missing before setup can be called finished.
     *
     * An owner must list a machine; an explorer need not — that is exactly what the two
     * roles on the Role screen are for. Returning the list rather than a boolean lets
     * the caller tell the person which screen to go back to.
     */
    missingForOnboarding() {
      const missing = [];
      if (!userType) missing.push({ field: 'userType', message: 'Pick whether you own a printer.' });
      if (!experience) missing.push({ field: 'experience', message: 'Pick an experience level.' });
      if (userType === UserType.OWNER && printers.length === 0) {
        missing.push({ field: 'printers', message: 'Add at least one printer.' });
      }
      return missing;
    },

    canCompleteOnboarding() {
      return this.missingForOnboarding().length === 0;
    },

    /** Returns a new frozen user; the original is never mutated. */
    withChanges(changes) {
      return makeUser({
        id,
        email: changes.email ?? emailValue,
        displayName: changes.displayName ?? name,
        username: 'username' in changes ? changes.username : usernameValue,
        bio: changes.bio ?? bioValue,
        photoUrl: 'photoUrl' in changes ? changes.photoUrl : photoUrl,
        photoMediaId: 'photoMediaId' in changes ? changes.photoMediaId : photoMediaId,
        mobile: 'mobile' in changes ? changes.mobile : mobile,
        location: changes.location ?? locationValue,
        gender: 'gender' in changes ? changes.gender : gender,
        userType: changes.userType ?? userType,
        experience: changes.experience ?? experience,
        role: changes.role ?? role,
        status: changes.status ?? status,
        emailVerifiedAt: changes.emailVerifiedAt ?? emailVerifiedAt,
        onboardingStep: changes.onboardingStep ?? onboardingStep,
        onboardingCompletedAt: changes.onboardingCompletedAt ?? onboardingCompletedAt,
        hasPassword: changes.hasPassword ?? hasPassword,
        hasGoogleIdentity: changes.hasGoogleIdentity ?? hasGoogleIdentity,
        ownedPrinters: changes.ownedPrinters ?? printers,
        materialIds: changes.materialIds ?? materials,
        interests: changes.interests ?? interestList,
        stats: changes.stats ?? stats,
        createdAt,
        updatedAt,
      });
    },
  });
}

/**
 * The guard every use case runs before letting someone act.
 *
 * Suspension and deletion are checked here rather than in middleware so that a code path
 * which does not go through HTTP cannot skip it.
 */
export function assertUserCanAct(user) {
  if (!user) throw new DomainError('No such account.', 'USER_NOT_FOUND');
  if (user.isSuspended()) throw new DomainError('This account is suspended.', 'ACCOUNT_SUSPENDED');
  if (user.isDeleted()) throw new DomainError('This account was deleted.', 'ACCOUNT_DELETED');
}
