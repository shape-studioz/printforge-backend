/**
 * The two kinds of content, and what can happen to them.
 *
 * `QUESTION` and `SHOWCASE` are one table and two shapes: a question is asking for help
 * and can be solved, a showcase is showing work and never is. Everything else — likes,
 * saves, comments, media — applies to both.
 */

export const PostType = Object.freeze({
  QUESTION: 'question',
  SHOWCASE: 'showcase',
});

export const PostStatus = Object.freeze({
  OPEN: 'open',
  SOLVED: 'solved',
});

export const POST_TYPES = Object.values(PostType);
export const POST_STATUSES = Object.values(PostStatus);

/**
 * Who a post is for. `private` is the author alone. A private account narrows `public`
 * to its followers, so the author never has to go back and edit old posts.
 */
export const PostVisibility = Object.freeze({
  PUBLIC: 'public',
  FOLLOWERS: 'followers',
  PRIVATE: 'private',
});

export const POST_VISIBILITIES = Object.values(PostVisibility);

/** How a listing is ordered. `TOP` is engagement-weighted, `RECENT` is the feed default. */
export const PostSort = Object.freeze({
  RECENT: 'recent',
  TOP: 'top',
});

export const POST_SORTS = Object.values(PostSort);

/** How a thread's answers are ordered. Accepted first is the default: it is the answer. */
export const AnswerSort = Object.freeze({
  ACCEPTED_FIRST: 'accepted-first',
  VOTES: 'votes',
  RECENT: 'recent',
});

export const ANSWER_SORTS = Object.values(AnswerSort);

/** `/me/activity` and a profile's tabs. */
export const ActivityFilter = Object.freeze({
  ALL: 'all',
  POSTS: 'posts',
  ANSWERS: 'answers',
  COMMENTS: 'comments',
});

export const ACTIVITY_FILTERS = Object.values(ActivityFilter);

export const ProfileTab = Object.freeze({
  POSTS: 'posts',
  ANSWERS: 'answers',
  PRINTS: 'prints',
  SAVED: 'saved',
});

export const PROFILE_TABS = Object.values(ProfileTab);

/**
 * How long an author may quietly edit their own post.
 *
 * After this the edit still works but is stamped `editedAt`, which the client shows.
 * Silently rewriting a question after five people answered it is how a thread stops
 * making sense to everyone who reads it later.
 */
export const SILENT_EDIT_WINDOW_MINUTES = 15;

/** A vote is up, down, or withdrawn. `0` is the withdrawal, not a third opinion. */
export const VoteValue = Object.freeze({
  UP: 1,
  DOWN: -1,
  NONE: 0,
});

export const VOTE_VALUES = Object.values(VoteValue);

export const MAX_TAGS_PER_POST = 8;
export const MAX_TRIED_ITEMS = 12;
