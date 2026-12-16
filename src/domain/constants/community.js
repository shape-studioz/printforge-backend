/**
 * A community is a room with its own feed, its own rules and its own moderators.
 *
 * `visibility` hides the *posts*, never the room. A private community is still
 * findable and still has a join button — a room nobody can discover is a room nobody
 * joins, and joining is the only thing that makes the feature work.
 */

export const CommunityVisibility = Object.freeze({
  PUBLIC: 'public',
  PRIVATE: 'private',
});

export const COMMUNITY_VISIBILITIES = Object.values(CommunityVisibility);

/** `open` lets anyone in; `request` puts them in the moderators' queue. */
export const JoinPolicy = Object.freeze({
  OPEN: 'open',
  REQUEST: 'request',
});

export const JOIN_POLICIES = Object.values(JoinPolicy);

export const MemberRole = Object.freeze({
  OWNER: 'owner',
  MODERATOR: 'moderator',
  MEMBER: 'member',
});

export const MEMBER_ROLES = Object.values(MemberRole);

export const MembershipStatus = Object.freeze({
  ACTIVE: 'active',
  PENDING: 'pending',
  BANNED: 'banned',
});

export const MEMBERSHIP_STATUSES = Object.values(MembershipStatus);

/** How a community directory is ordered. */
export const CommunitySort = Object.freeze({
  POPULAR: 'popular',
  RECENT: 'recent',
});

export const COMMUNITY_SORTS = Object.values(CommunitySort);

export const MAX_COMMUNITY_RULES = 15;
export const MAX_COMMUNITY_TAGS = 10;
