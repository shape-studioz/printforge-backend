/**
 * Who follows whom.
 *
 * A port of its own rather than more methods on `UserRepository`, because the feed and
 * the notification fan-out both depend on it and neither cares about profiles. When
 * "following" grows mute and close-friend variants, they land here and nothing else
 * moves.
 */
import { definePort } from './define-port.js';

export const FollowRepositoryPort = definePort('FollowRepository', [
  'follow',
  'unfollow',
  'isFollowing',
  'listFollowers',
  'listFollowing',
  'listFollowingIds',
  'getViewerFollowState',

  // Asking to follow a private account
  'createRequest',
  'deleteRequest',
  'listRequests',
  'acceptAllRequests',
]);
