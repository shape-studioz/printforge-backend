/**
 * A community.
 *
 * The permission questions live here rather than in the use cases because the same
 * three — may I read this, may I post here, may I moderate — are asked from the feed,
 * from the composer and from the moderation screens. Three copies would be two copies
 * too many, and the one that drifts is the one guarding the private room.
 */
import { DomainError, DomainValidationError } from '../errors.js';
import { UserRole } from '../constants/user.js';
import {
  CommunityVisibility,
  JoinPolicy,
  MemberRole,
  MembershipStatus,
  MAX_COMMUNITY_RULES,
  MAX_COMMUNITY_TAGS,
} from '../constants/community.js';
import { makeSlug } from '../value-objects/slug.js';
import { normaliseTags } from '../value-objects/tag.js';

const MIN_NAME = 3;
const MAX_NAME = 80;
const MAX_DESCRIPTION = 2_000;
const MAX_RULE = 200;

export function makeCommunity({
  id = null,
  slug,
  name,
  description = '',
  visibility = CommunityVisibility.PUBLIC,
  joinPolicy = JoinPolicy.OPEN,
  tech = null,
  printerId = null,
  tags = [],
  rules = [],
  avatarUrl = null,
  bannerUrl = null,
  createdBy,
  memberCount = 0,
  postCount = 0,
  createdAt = null,
  updatedAt = null,
  deletedAt = null,
} = {}) {
  const issues = [];

  const nameValue = String(name ?? '').trim();
  if (nameValue.length < MIN_NAME || nameValue.length > MAX_NAME) {
    issues.push({ field: 'name', message: `A name is ${MIN_NAME} to ${MAX_NAME} characters.` });
  }

  const descriptionValue = String(description ?? '').trim();
  if (descriptionValue.length > MAX_DESCRIPTION) {
    issues.push({ field: 'description', message: 'That description is too long.' });
  }

  if (!createdBy) issues.push({ field: 'createdBy', message: 'A community needs an owner.' });

  const ruleValues = (Array.isArray(rules) ? rules : [])
    .map((rule) => String(rule ?? '').trim())
    .filter(Boolean);
  if (ruleValues.length > MAX_COMMUNITY_RULES) {
    issues.push({ field: 'rules', message: `At most ${MAX_COMMUNITY_RULES} rules.` });
  }
  if (ruleValues.some((rule) => rule.length > MAX_RULE)) {
    issues.push({ field: 'rules', message: 'Keep each rule to one line.' });
  }

  const tagValues = normaliseTags(tags).slice(0, MAX_COMMUNITY_TAGS);

  // The slug is the one field whose own validation message is worth keeping, so it is
  // built last and its error surfaces with everything else already collected.
  let slugValue = null;
  try {
    slugValue = makeSlug(slug ?? nameValue);
  } catch (err) {
    if (err instanceof DomainValidationError) issues.push(...err.issues);
    else throw err;
  }

  if (issues.length) throw new DomainValidationError(issues);

  const isMember = (membership) => membership?.status === MembershipStatus.ACTIVE;

  const isStaff = (membership, user) =>
    (isMember(membership) &&
      (membership.role === MemberRole.OWNER || membership.role === MemberRole.MODERATOR)) ||
    user?.role === UserRole.ADMIN ||
    user?.role === UserRole.MODERATOR;

  return Object.freeze({
    id,
    slug: slugValue,
    name: nameValue,
    description: descriptionValue,
    visibility,
    joinPolicy,
    tech,
    printerId,
    tags: Object.freeze(tagValues),
    rules: Object.freeze(ruleValues),
    avatarUrl,
    bannerUrl,
    createdBy,
    memberCount,
    postCount,
    createdAt,
    updatedAt,
    deletedAt,

    isDeleted: () => Boolean(deletedAt),
    isPrivate: () => visibility === CommunityVisibility.PRIVATE,
    needsApproval: () => joinPolicy === JoinPolicy.REQUEST,

    /** The room itself is always findable; only its posts are gated. */
    canBeReadBy: (membership, user) =>
      visibility === CommunityVisibility.PUBLIC || isMember(membership) || isStaff(membership, user),

    canPostIn: (membership) => isMember(membership),
    isStaff: (membership, user) => isStaff(membership, user),
    isOwner: (membership, user) =>
      membership?.role === MemberRole.OWNER || user?.role === UserRole.ADMIN,
  });
}

/** Readable, or 404 — a private room's posts do not advertise that they exist. */
export function assertCanRead({ community, membership, user }) {
  if (!community) throw new DomainError('That community does not exist.', 'COMMUNITY_NOT_FOUND');
  if (community.isDeleted()) throw new DomainError('That community does not exist.', 'COMMUNITY_NOT_FOUND');
  if (!community.canBeReadBy(membership, user)) {
    throw new DomainError('That community is private.', 'COMMUNITY_PRIVATE');
  }
}

export function assertCanModerate({ community, membership, user }) {
  if (!community) throw new DomainError('That community does not exist.', 'COMMUNITY_NOT_FOUND');
  if (!community.isStaff(membership, user)) {
    throw new DomainError('Only a moderator of this community can do that.', 'NOT_COMMUNITY_STAFF');
  }
}

/**
 * The owner cannot leave or be demoted while they are the only one.
 *
 * A room with no owner is a room nobody can fix: no one can approve a request, remove a
 * post, or hand it on. Transfer first, then leave.
 */
export function assertCanLeave({ membership, ownerCount }) {
  if (membership?.role === MemberRole.OWNER && ownerCount <= 1) {
    throw new DomainError(
      'Hand the community to someone else before you leave it.',
      'LAST_OWNER_CANNOT_LEAVE',
    );
  }
}
