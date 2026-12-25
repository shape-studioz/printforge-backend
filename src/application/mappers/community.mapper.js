/**
 * Community rows → the domain, and → the API.
 *
 * Every community payload carries a `viewer` block: the header has to choose between
 * "Join", "Requested", "Leave" and the moderation menu, and it must not need a second
 * call to find out which.
 */
import { makeCommunity } from '../../domain/entities/community.entity.js';
import { MembershipStatus, MemberRole } from '../../domain/constants/community.js';
import { toApiUserCard } from './user.mapper.js';

export function toDomainCommunity(row) {
  if (!row) return null;
  return makeCommunity({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description ?? '',
    visibility: row.visibility,
    joinPolicy: row.join_policy,
    tech: row.tech ?? null,
    printerId: row.printer_id ?? null,
    tags: row.tags ?? [],
    rules: row.rules ?? [],
    avatarUrl: row.avatar_url ?? null,
    bannerUrl: row.banner_url ?? null,
    createdBy: row.created_by,
    memberCount: row.member_count ?? 0,
    postCount: row.post_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? null,
  });
}

/** The membership a joined query already carried, in the shape the entity expects. */
export function toMembership(row) {
  if (!row) return null;
  if (row.viewer_status === undefined && row.status === undefined) return null;
  const status = row.viewer_status ?? row.status ?? null;
  if (!status) return null;
  return { role: row.viewer_role ?? row.role ?? MemberRole.MEMBER, status };
}

function viewerBlock(row, { viewerId, community, membership }) {
  const joined = membership?.status === MembershipStatus.ACTIVE;
  return {
    member: joined,
    pending: membership?.status === MembershipStatus.PENDING,
    banned: membership?.status === MembershipStatus.BANNED,
    role: joined ? membership.role : null,
    canPost: joined,
    canModerate: community.isStaff(membership, viewerId ? { id: viewerId } : null),
    isOwner: membership?.role === MemberRole.OWNER,
  };
}

/** A card in the directory — no rules, no description beyond a line. */
export function toApiCommunityCard(row, { viewerId = null } = {}) {
  if (!row) return null;
  const community = toDomainCommunity(row);
  const membership = toMembership(row);
  return {
    id: community.id,
    slug: community.slug,
    name: community.name,
    description: community.description.slice(0, 160),
    visibility: community.visibility,
    joinPolicy: community.joinPolicy,
    tech: community.tech,
    avatarUrl: community.avatarUrl,
    tags: [...community.tags],
    counts: { members: community.memberCount, posts: community.postCount, online: row.online_count ?? 0 },
    viewer: viewerBlock(row, { viewerId, community, membership }),
  };
}

export function toApiCommunity(row, { viewerId = null } = {}) {
  if (!row) return null;
  const community = toDomainCommunity(row);
  const membership = toMembership(row);
  return {
    id: community.id,
    slug: community.slug,
    name: community.name,
    description: community.description,
    visibility: community.visibility,
    joinPolicy: community.joinPolicy,
    tech: community.tech,
    printer: community.printerId
      ? { id: community.printerId, label: `${row.printer_brand ?? ''} ${row.printer_model ?? ''}`.trim() }
      : null,
    tags: [...community.tags],
    rules: [...community.rules],
    avatarUrl: community.avatarUrl,
    bannerUrl: community.bannerUrl,
    createdBy: community.createdBy,
    createdAt: community.createdAt,
    counts: { members: community.memberCount, posts: community.postCount, online: row.online_count ?? 0 },
    viewer: viewerBlock(row, { viewerId, community, membership }),
  };
}

/** A member row: the person's card, plus what they are in this room. */
export function toApiMember(row, { viewerId = null } = {}) {
  if (!row) return null;
  return {
    ...toApiUserCard(row, { viewerId }),
    membership: { role: row.role, status: row.status, joinedAt: row.created_at },
  };
}
