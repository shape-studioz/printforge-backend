/** `CommentRepositoryPort`, backed by Postgres. */
import { CommentRepositoryPort } from '../../../../application/repositories/comment.repository.js';
import { commentDb } from '../data-access/comment.db.js';
import { delegate } from './delegate.js';

export function makePostgresCommentRepository({ db = commentDb } = {}) {
  return delegate(CommentRepositoryPort, db);
}
