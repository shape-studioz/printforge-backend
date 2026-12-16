/**
 * Where someone is in setup.
 *
 * Mirrors `OnboardingStep` in the app's `SessionStore`, in order, so "which step comes
 * next" is answerable on either side without a lookup table. The app keeps this in local
 * DataStore today and loses it on reinstall; it belongs on the server so setup resumes.
 */

export const OnboardingStep = Object.freeze({
  TUTORIAL: 'tutorial',
  LOGIN: 'login',
  ROLE: 'role',
  BASIC_INFO: 'basic_info',
  PRINTERS: 'printers',
  FILAMENTS: 'filaments',
  INTERESTS: 'interests',
  DONE: 'done',
});

/** Order matters: `nextStep` walks this array. */
export const ONBOARDING_STEPS = [
  OnboardingStep.TUTORIAL,
  OnboardingStep.LOGIN,
  OnboardingStep.ROLE,
  OnboardingStep.BASIC_INFO,
  OnboardingStep.PRINTERS,
  OnboardingStep.FILAMENTS,
  OnboardingStep.INTERESTS,
  OnboardingStep.DONE,
];

export function nextStep(current) {
  const index = ONBOARDING_STEPS.indexOf(current);
  if (index < 0 || index === ONBOARDING_STEPS.length - 1) return OnboardingStep.DONE;
  return ONBOARDING_STEPS[index + 1];
}

export function isValidStep(step) {
  return ONBOARDING_STEPS.includes(step);
}
