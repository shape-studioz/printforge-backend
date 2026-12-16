/** Comments on posts and answers, and their likes. */
import { definePort } from './define-port.js';

export const CommentRepositoryPort = definePort('CommentRepository', [
  'create',
  'findById',
  'update',
  'softDelete',
  'listForPost',
  'listByAuthor',
  'like',
  'unlike',
  'getViewerLikes',
]);
