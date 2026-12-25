/**
 * Post rows → the wire.
 *
 * Two shapes, deliberately:
 *
 *   toApiPostCard  what a feed row needs — the body truncated, no `tried` list
 *   toApiPost      the full thread screen
 *
 * Sending the full body for every card means a twenty-post feed carries 400 KB of text
 * the screen never renders. Truncating in the client does not help: the bytes already
 * crossed the network, on a phone, probably on mobile data.
 */
import { makePost } from '../../domain/entities/post.entity.js';
import { isVideoType } from '../../domain/constants/media.js';

const CARD_EXCERPT = 280;

/** Row → entity, when a use case needs to *ask* the domain something. */
export function toDomainPost(row) {
  if (!row) return null;
  return makePost({
    id: row.id,
    authorId: row.author_id,
    communityId: row.community_id ?? null,
    type: row.type,
    title: row.title,
    body: row.body ?? '',
    printerId: row.printer_id ?? null,
    symptomId: row.symptom_id ?? null,
    materialId: row.material_id ?? null,
    printContext: row.print_context ?? {},
    tags: row.tags ?? [],
    tried: row.tried ?? [],
    status: row.status,
    visibility: row.visibility,
    acceptedAnswerId: row.accepted_answer_id ?? null,
    likeCount: row.like_count ?? 0,
    answerCount: row.answer_count ?? 0,
    commentCount: row.comment_count ?? 0,
    saveCount: row.save_count ?? 0,
    viewCount: row.view_count ?? 0,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
    editedAt: row.edited_at ?? null,
    deletedAt: row.deleted_at ?? null,
  });
}

/** The author block every card and thread carries. */
export function toApiAuthor(row, prefix = 'author') {
  return {
    id: row[`${prefix}_id`],
    displayName: row[`${prefix}_display_name`],
    username: row[`${prefix}_username`],
    photoUrl: row[`${prefix}_photo_url`] ?? null,
    userType: row[`${prefix}_user_type`] ?? null,
    experience: row[`${prefix}_experience`] ?? null,
  };
}

/** The labels a card renders instead of making the client resolve catalog ids. */
function toApiContext(row) {
  return {
    printer: row.printer_id
      ? {
          id: row.printer_id,
          brand: row.printer_brand,
          model: row.printer_model,
          displayName: `${row.printer_brand} ${row.printer_model}`,
          tech: row.printer_tech,
        }
      : null,
    material: row.material_id ? { id: row.material_id, name: row.material_name } : null,
    symptom: row.symptom_id
      ? { id: row.symptom_id, label: row.symptom_label, group: row.symptom_group }
      : null,
  };
}

function toApiCounts(row) {
  return {
    likes: row.like_count ?? 0,
    answers: row.answer_count ?? 0,
    comments: row.comment_count ?? 0,
    saves: row.save_count ?? 0,
    views: row.view_count ?? 0,
  };
}

function toApiViewer(row, viewerId) {
  return {
    liked: Boolean(row.viewer_liked),
    saved: Boolean(row.viewer_saved),
    isAuthor: Boolean(viewerId) && row.author_id === viewerId,
  };
}

/**
 * The card's picture, or null when the post has none.
 *
 * `publicUrl` is the storage adapter's URL builder, handed down for the same reason the
 * media mapper takes it: this layer must not know which bucket the bytes live in.
 */
function toApiCover(row, publicUrl) {
  if (!row.cover_object_path || !publicUrl) return null;
  return {
    url: publicUrl(row.cover_object_path),
    contentType: row.cover_content_type,
    isVideo: isVideoType(row.cover_content_type),
  };
}

export function toApiPostCard(row, { viewerId = null, publicUrl = null } = {}) {
  if (!row) return null;
  const body = row.body ?? '';
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    excerpt: body.length > CARD_EXCERPT ? `${body.slice(0, CARD_EXCERPT).trimEnd()}…` : body,
    truncated: body.length > CARD_EXCERPT,
    status: row.status,
    solved: row.status === 'solved',
    visibility: row.visibility,
    tags: row.tags ?? [],
    author: toApiAuthor(row),
    context: toApiContext(row),
    counts: toApiCounts(row),
    communityId: row.community_id ?? null,
    cover: toApiCover(row, publicUrl),
    viewer: toApiViewer(row, viewerId),
    // Always ISO-8601 UTC. The client renders "2 h ago"; the server never sends a
    // display string, because "Just now" cached for an hour is how the app looks broken.
    createdAt: row.created_at,
    editedAt: row.edited_at ?? null,
  };
}

export function toApiPost(row, { viewerId = null, media = [] } = {}) {
  if (!row) return null;
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body ?? '',
    status: row.status,
    solved: row.status === 'solved',
    visibility: row.visibility,
    acceptedAnswerId: row.accepted_answer_id ?? null,
    tags: row.tags ?? [],
    tried: row.tried ?? [],
    printContext: row.print_context ?? {},
    author: toApiAuthor(row),
    context: toApiContext(row),
    counts: toApiCounts(row),
    communityId: row.community_id ?? null,
    media,
    viewer: toApiViewer(row, viewerId),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    editedAt: row.edited_at ?? null,
  };
}

/**
 * Explore's "Fixes" tab: the question and the answer that solved it, in one object.
 *
 * The whole point of the screen is reading the fix without opening the thread, so the
 * answer body travels with the card.
 */
export function toApiFix(row, { viewerId = null, publicUrl = null } = {}) {
  return {
    post: toApiPostCard(row, { viewerId, publicUrl }),
    fix: {
      id: row.fix_answer_id,
      body: row.fix_body,
      votes: row.fix_vote_count ?? 0,
      author: {
        id: null,
        displayName: row.fix_author_display_name,
        username: row.fix_author_username,
        photoUrl: row.fix_author_photo_url ?? null,
      },
    },
  };
}

/** The composer's "this may already be solved" hint — small on purpose. */
export function toApiSimilarSolved(row) {
  return {
    id: row.id,
    title: row.title,
    symptom: row.symptom_id ? { id: row.symptom_id, label: row.symptom_label } : null,
    answers: row.answer_count ?? 0,
    likes: row.like_count ?? 0,
    fix: row.fix_answer_id
      ? { id: row.fix_answer_id, excerpt: String(row.fix_body ?? '').slice(0, 200) }
      : null,
    matchScore: row.match_score ?? 0,
    createdAt: row.created_at,
  };
}

export function toApiActivityItem(row) {
  return {
    kind: row.kind,
    id: row.id,
    postId: row.post_id,
    postTitle: row.title,
    postType: row.type,
    postStatus: row.status,
    excerpt: String(row.excerpt ?? '').slice(0, 200),
    createdAt: row.created_at,
  };
}

export function toApiTrendingTag(row) {
  return { tag: row.tag, postCount: row.post_count };
}
