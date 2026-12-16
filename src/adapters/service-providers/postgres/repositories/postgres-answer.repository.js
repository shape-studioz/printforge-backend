/** `AnswerRepositoryPort`, backed by Postgres. */
import { AnswerRepositoryPort } from '../../../../application/repositories/answer.repository.js';
import { answerDb } from '../data-access/answer.db.js';
import { delegate } from './delegate.js';

export function makePostgresAnswerRepository({ db = answerDb } = {}) {
  return delegate(AnswerRepositoryPort, db);
}
