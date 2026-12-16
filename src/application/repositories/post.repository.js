/**
 * Posts, and everything that happens to one.
 *
 * `list` is deliberately one method with a filter object rather than a dozen named
 * finders. Home, Explore/Showcase, Explore/Forge Help, a community feed, a profile tab
 * and search are the same query with different predicates — splitting them produces six
 * copies of the same keyset paging and the same viewer-state join, and five of them
 * drift.
 *
 * `getViewerState` is separate so a caller that already has posts (a saved list, a
 * search) can fill in liked/saved without re-running the listing.
 */
import { definePort } from './define-port.js';

export const PostRepositoryPort = definePort('PostRepository', [
  'create',
  'findById',
  'update',
  'softDelete',
  'list',
  'listFeed',
  'listSaved',
  'listActivity',

  // Engagement
  'like',
  'unlike',
  'save',
  'unsave',
  'recordView',

  // Solving
  'setAcceptedAnswer',
  'clearAcceptedAnswer',

  // Discovery
  'listFixes',
  'findSimilarSolved',
  'listTrendingTags',

  'getViewerState',
  'adjustCounters',
]);
