/**
 * Request shapes for `/v1/communities`.
 *
 * The slug is absent from both the create and the update body on purpose: it is derived
 * from the name on creation and never changes afterwards. A renameable address is a
 * link that dies.
 */
import { z } from 'zod';
import {
  COMMUNITY_VISIBILITIES,
  JOIN_POLICIES,
  COMMUNITY_SORTS,
  MEMBER_ROLES,
  MEMBERSHIP_STATUSES,
  MAX_COMMUNITY_RULES,
  MAX_COMMUNITY_TAGS,
} from '../../../../domain/constants/community.js';
import { TECHNOLOGIES } from '../../../../domain/constants/technology.js';
import { POST_SORTS } from '../../../../domain/constants/post.js';

const catalogId = z.string().trim().min(1).max(120);
const cursor = z.string().trim().min(1).max(512).optional();
const limit = z.coerce.number().int().min(1).max(50).default(20);

export const createCommunityBody = z.object({
  name: z.string().trim().min(3).max(80),
  // Optional: the server derives one from the name, and most people never type it.
  slug: z.string().trim().min(3).max(40).optional(),
  description: z.string().trim().max(2000).default(''),
  visibility: z.enum(COMMUNITY_VISIBILITIES).default('public'),
  joinPolicy: z.enum(JOIN_POLICIES).default('open'),
  tech: z.enum(TECHNOLOGIES).nullish(),
  printerId: catalogId.nullish(),
  tags: z.array(z.string().trim().min(1).max(60)).max(MAX_COMMUNITY_TAGS).default([]),
  rules: z.array(z.string().trim().min(1).max(200)).max(MAX_COMMUNITY_RULES).default([]),
  avatarUrl: z.url().nullish(),
  bannerUrl: z.url().nullish(),
});

export const updateCommunityBody = z
  .object({
    name: z.string().trim().min(3).max(80).optional(),
    description: z.string().trim().max(2000).optional(),
    visibility: z.enum(COMMUNITY_VISIBILITIES).optional(),
    joinPolicy: z.enum(JOIN_POLICIES).optional(),
    tech: z.enum(TECHNOLOGIES).nullish(),
    printerId: catalogId.nullish(),
    tags: z.array(z.string().trim().min(1).max(60)).max(MAX_COMMUNITY_TAGS).optional(),
    rules: z.array(z.string().trim().min(1).max(200)).max(MAX_COMMUNITY_RULES).optional(),
    avatarUrl: z.url().nullish(),
    bannerUrl: z.url().nullish(),
  })
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to change.');

export const listCommunitiesQuery = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  tech: z.enum(TECHNOLOGIES).optional(),
  printerId: catalogId.optional(),
  sort: z.enum(COMMUNITY_SORTS).default('popular'),
  limit,
  cursor,
});

export const communityPostsQuery = z.object({
  sort: z.enum(POST_SORTS).default('recent'),
  limit,
  cursor,
});

export const membersQuery = z.object({
  status: z.enum(MEMBERSHIP_STATUSES).default('active'),
  limit,
  cursor,
});

export const setMembershipBody = z
  .object({
    role: z.enum(MEMBER_ROLES).optional(),
    status: z.enum(MEMBERSHIP_STATUSES).optional(),
    remove: z.boolean().default(false),
  })
  .refine(
    (body) => body.remove || body.role || body.status,
    'Say what to change: a role, a status, or remove.',
  );

export const pageQuery = z.object({ limit, cursor });

/** `:idOrSlug` — a UUID or a slug, because a shared link carries the slug. */
export const communityRefParam = z.object({
  idOrSlug: z.union([z.uuid(), z.string().trim().regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/)]),
});

export const communityIdParam = z.object({ communityId: z.uuid() });
export const communityMemberParams = z.object({ communityId: z.uuid(), userId: z.uuid() });
