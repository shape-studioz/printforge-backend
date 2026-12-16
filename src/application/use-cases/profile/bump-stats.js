/**
 * Adjust a profile counter by a delta.
 *
 * Exposed as a use case because the content phases need it from inside their own
 * transactions: posting a question is one write that both inserts the post and bumps
 * `questions`, and those must not be able to disagree.
 */
export function makeBumpStats({ userRepository }) {
  return async function bumpStats({ userId, deltas }) {
    return userRepository.bumpStats(userId, deltas);
  };
}
