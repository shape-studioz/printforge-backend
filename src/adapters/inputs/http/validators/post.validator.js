/**
 * Request shapes for `/v1/posts`, `/v1/feed` and `/v1/explore`.
 *
 * Tags arrive however the user typed them and are normalised in the domain, so the
 * schema only caps how many there are — rejecting "Bed Adhesion!" here would make the
 * client responsible for a rule the server already knows.
 */
import { z } from 'zod';
import {
  POST_TYPES,
  POST_STATUSES,
  POST_VISIBILITIES,
  POST_SORTS,
  ANSWER_SORTS,
  ACTIVITY_FILTERS,
  PROFILE_TABS,
  VOTE_VALUES,
  MAX_TAGS_PER_POST,
  MAX_TRIED_ITEMS,
} from '../../../../domain/constants/post.js';

const catalogId = z.string().trim().min(1).max(120);
const mediaIds = z.array(z.uuid()).max(10).default([]);
const cursor = z.string().trim().min(1).max(512).optional();
const limit = z.coerce.number().int().min(1).max(50).default(20);

/**
 * The slicer settings behind a failed print.
 *
 * Every field is optional: someone asking "why is my first layer like this" at midnight
 * should not have to fill a form, and the ones they do give are what makes the question
 * answerable without three rounds of "what temperature?".
 */
export const printContextSchema = z
  .object({
    layerHeightMm: z.coerce.number().optional(),
    nozzleMm: z.coerce.number().optional(),
    nozzleTempC: z.coerce.number().optional(),
    bedTempC: z.coerce.number().optional(),
    chamberTempC: z.coerce.number().optional(),
    printSpeedMmS: z.coerce.number().optional(),
    infillPercent: z.coerce.number().optional(),
    wallCount: z.coerce.number().int().optional(),
    exposureSeconds: z.coerce.number().optional(),
    liftSpeedMmMin: z.coerce.number().optional(),
    supports: z.boolean().optional(),
    filamentBrand: z.string().trim().max(120).optional(),
    slicer: z.string().trim().max(120).optional(),
  })
  .strict();

export const createPostBody = z.object({
  type: z.enum(POST_TYPES),
  title: z.string().trim().min(5).max(200),
  body: z.string().trim().max(40_000).optional(),
  printerId: catalogId.nullish(),
  materialId: catalogId.nullish(),
  symptomId: catalogId.nullish(),
  communityId: z.uuid().nullish(),
  tags: z.array(z.string().trim().min(1).max(60)).max(MAX_TAGS_PER_POST).default([]),
  tried: z.array(z.string().trim().min(1).max(200)).max(MAX_TRIED_ITEMS).default([]),
  printContext: printContextSchema.nullish(),
  visibility: z.enum(POST_VISIBILITIES).default('public'),
  mediaIds,
});

export const updatePostBody = z
  .object({
    title: z.string().trim().min(5).max(200).optional(),
    body: z.string().trim().max(40_000).optional(),
    printerId: catalogId.nullish(),
    materialId: catalogId.nullish(),
    symptomId: catalogId.nullish(),
    tags: z.array(z.string().trim().min(1).max(60)).max(MAX_TAGS_PER_POST).optional(),
    tried: z.array(z.string().trim().min(1).max(200)).max(MAX_TRIED_ITEMS).optional(),
    printContext: printContextSchema.nullish(),
    visibility: z.enum(POST_VISIBILITIES).optional(),
    mediaIds: z.array(z.uuid()).max(10).optional(),
  })
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to change.');

export const listPostsQuery = z.object({
  type: z.enum(POST_TYPES).optional(),
  status: z.enum(POST_STATUSES).optional(),
  printerId: catalogId.optional(),
  materialId: catalogId.optional(),
  symptomId: catalogId.optional(),
  communityId: z.uuid().optional(),
  authorId: z.uuid().optional(),
  tag: z.string().trim().min(1).max(60).optional(),
  q: z.string().trim().min(1).max(200).optional(),
  sort: z.enum(POST_SORTS).default('recent'),
  limit,
  cursor,
});

export const feedQuery = z.object({ limit, cursor });
export const pageQuery = z.object({ limit, cursor });

export const activityQuery = z.object({
  filter: z.enum(ACTIVITY_FILTERS).default('all'),
  limit,
  cursor,
});

export const profileTabQuery = z.object({
  tab: z.enum(PROFILE_TABS).default('posts'),
  limit,
  cursor,
});

export const trendingTagsQuery = z.object({
  days: z.coerce.number().int().min(1).max(90).default(7),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

/**
 * The composer's "already solved?" hint. Every field optional because it fires while
 * someone is still typing — the first keystroke should already be able to help.
 */
export const similarQuery = z.object({
  symptomId: catalogId.optional(),
  printerId: catalogId.optional(),
  materialId: catalogId.optional(),
  title: z.string().trim().min(3).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(20).default(5),
});

/** The Fixes library: solved questions with the answer that solved them. */
export const fixesQuery = z.object({
  group: z.string().trim().min(1).max(120).optional(),
  printerId: catalogId.optional(),
  symptomId: catalogId.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const likeBody = z.object({ liked: z.boolean() });
export const saveBody = z.object({ saved: z.boolean() });

export const postIdParam = z.object({ postId: z.uuid() });

/** Answers. */
export const createAnswerBody = z.object({
  body: z.string().trim().min(2).max(20_000),
  mediaIds,
});

export const updateAnswerBody = z.object({ body: z.string().trim().min(2).max(20_000) });

export const listAnswersQuery = z.object({
  sort: z.enum(ANSWER_SORTS).default('accepted-first'),
  limit,
  cursor,
});

export const voteBody = z.object({ value: z.coerce.number().int().refine((v) => VOTE_VALUES.includes(v)) });
export const acceptBody = z.object({ accepted: z.boolean().default(true) });
export const answerIdParam = z.object({ answerId: z.uuid() });
export const postAnswerParams = z.object({ postId: z.uuid(), answerId: z.uuid() });

/** Comments. */
export const createCommentBody = z.object({
  body: z.string().trim().min(1).max(4_000),
  answerId: z.uuid().nullish(),
  parentCommentId: z.uuid().nullish(),
});

export const updateCommentBody = z.object({ body: z.string().trim().min(1).max(4_000) });

export const listCommentsQuery = z.object({
  answerId: z.uuid().optional(),
  limit,
  cursor,
});

export const commentIdParam = z.object({ commentId: z.uuid() });

/** Social. */
export const followBody = z.object({ following: z.boolean() });
export const followRequestBody = z.object({ accept: z.boolean() });
export const userIdParam = z.object({ id: z.uuid() });
export const peopleSearchQuery = z.object({
  q: z.string().trim().min(1).max(80),
  limit,
  cursor,
});
