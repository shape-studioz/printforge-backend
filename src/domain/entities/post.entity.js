/**
 * A post: a question or a showcase.
 *
 * The rules that live here are the ones the product would be wrong without, regardless
 * of how the post arrived — HTTP, an import, a future queue consumer:
 *
 *  - a question is asking something, so it needs a body, not just a headline
 *  - only a question can be solved, and only by accepting an answer
 *  - the author may edit; after a short window the edit is stamped, because silently
 *    rewriting a question that five people already answered makes the thread nonsense
 *  - a moderator may delete anything; nobody else may delete someone else's post
 */
import { DomainError, DomainValidationError } from '../errors.js';
import { PostType, PostStatus, PostVisibility, POST_VISIBILITIES, POST_TYPES, POST_STATUSES, SILENT_EDIT_WINDOW_MINUTES, MAX_TAGS_PER_POST, MAX_TRIED_ITEMS } from '../constants/post.js';
import { UserRole } from '../constants/user.js';
import { normaliseTags } from '../value-objects/tag.js';
import { makePrintContext } from '../value-objects/print-context.js';

const MIN_TITLE = 5;
const MAX_TITLE = 200;
const MAX_BODY = 20_000;
const MIN_QUESTION_BODY = 10;

export function makePost({
  id = null,
  authorId,
  communityId = null,
  type,
  title,
  body = '',
  printerId = null,
  symptomId = null,
  materialId = null,
  printContext = {},
  tags = [],
  tried = [],
  status = PostStatus.OPEN,
  visibility = PostVisibility.PUBLIC,
  acceptedAnswerId = null,
  likeCount = 0,
  answerCount = 0,
  commentCount = 0,
  saveCount = 0,
  viewCount = 0,
  createdAt = null,
  updatedAt = null,
  editedAt = null,
  deletedAt = null,
} = {}) {
  const issues = [];

  if (!authorId) issues.push({ field: 'authorId', message: 'A post needs an author.' });
  if (!POST_TYPES.includes(type)) issues.push({ field: 'type', message: `Unknown post type "${type}".` });
  if (!POST_STATUSES.includes(status)) issues.push({ field: 'status', message: `Unknown status "${status}".` });
  if (!POST_VISIBILITIES.includes(visibility)) {
    issues.push({ field: 'visibility', message: `Unknown visibility "${visibility}".` });
  }

  const titleValue = String(title ?? '').trim().replace(/\s+/g, ' ');
  if (titleValue.length < MIN_TITLE) {
    issues.push({ field: 'title', message: `Give it a title of at least ${MIN_TITLE} characters.` });
  }
  if (titleValue.length > MAX_TITLE) {
    issues.push({ field: 'title', message: `A title is at most ${MAX_TITLE} characters.` });
  }

  const bodyValue = String(body ?? '').trim();
  if (bodyValue.length > MAX_BODY) {
    issues.push({ field: 'body', message: 'That post is too long.' });
  }
  // A question with a headline and nothing else cannot be answered, and the person who
  // posts it gets silence rather than help. A showcase is allowed to be just a photo.
  if (type === PostType.QUESTION && bodyValue.length < MIN_QUESTION_BODY) {
    issues.push({ field: 'body', message: 'Describe the problem — what happens, and what you expected.' });
  }

  // A showcase has nothing to be solved, so `solved` on one is incoherent rather than
  // merely unusual.
  if (status === PostStatus.SOLVED && type !== PostType.QUESTION) {
    issues.push({ field: 'status', message: 'Only a question can be solved.' });
  }
  if (status === PostStatus.SOLVED && !acceptedAnswerId) {
    issues.push({ field: 'acceptedAnswerId', message: 'A solved question has an accepted answer.' });
  }

  const tagList = normaliseTags(tags);
  if (tagList.length > MAX_TAGS_PER_POST) {
    issues.push({ field: 'tags', message: `Up to ${MAX_TAGS_PER_POST} tags.` });
  }

  const triedList = (Array.isArray(tried) ? tried : [])
    .map((t) => String(t ?? '').trim())
    .filter(Boolean)
    .slice(0, MAX_TRIED_ITEMS);

  let context = {};
  try {
    context = makePrintContext(printContext);
  } catch (err) {
    if (err instanceof DomainValidationError) issues.push(...err.issues);
    else throw err;
  }

  if (issues.length) throw new DomainValidationError(issues);

  const frozenTags = Object.freeze([...tagList]);
  const frozenTried = Object.freeze([...triedList]);

  return Object.freeze({
    id,
    authorId,
    communityId,
    type,
    title: titleValue,
    body: bodyValue,
    printerId,
    symptomId,
    materialId,
    printContext: context,
    tags: frozenTags,
    tried: frozenTried,
    status,
    visibility,
    acceptedAnswerId,
    likeCount,
    answerCount,
    commentCount,
    saveCount,
    viewCount,
    createdAt,
    updatedAt,
    editedAt,
    deletedAt,

    isQuestion: () => type === PostType.QUESTION,
    isShowcase: () => type === PostType.SHOWCASE,
    isSolved: () => status === PostStatus.SOLVED,
    isDeleted: () => Boolean(deletedAt),
    isAuthor: (userId) => Boolean(userId) && userId === authorId,

    /** Only the author edits. A moderator removes; they do not rewrite someone's words. */
    canBeEditedBy: (user) => Boolean(user) && user.id === authorId,

    canBeDeletedBy: (user) =>
      Boolean(user) && (user.id === authorId || user.role === UserRole.ADMIN || user.role === UserRole.MODERATOR),

    /** Past the quiet window, an edit is public. */
    editIsVisible(now = new Date()) {
      if (!createdAt) return false;
      const minutes = (now.getTime() - new Date(createdAt).getTime()) / 60_000;
      return minutes > SILENT_EDIT_WINDOW_MINUTES;
    },

    /** Accepting is the post author's call alone — that is what makes the badge mean anything. */
    canAcceptAnswers: (userId) => type === PostType.QUESTION && userId === authorId,
  });
}

/** The guard a use case runs before letting someone act on a post. */
export function assertPostIsActionable(post) {
  if (!post) throw new DomainError('That post does not exist.', 'POST_NOT_FOUND');
  if (post.isDeleted()) throw new DomainError('That post was deleted.', 'POST_DELETED');
}
