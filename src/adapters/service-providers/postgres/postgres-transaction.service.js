/**
 * `TransactionServicePort`, backed by the Postgres pool.
 *
 * The pool keeps the open transaction's client in async-local storage, so a use case
 * calls `transaction.run(fn)` and every query inside `fn` — however many layers down —
 * joins it without anyone passing a client around.
 */
import { TransactionServicePort } from '../../../application/services/transaction.service.js';
import { withTransaction, inTransaction } from './pool.js';

export function makePostgresTransactionService() {
  return TransactionServicePort.assertImplements({
    run: (fn) => withTransaction(() => fn()),
    isActive: () => inTransaction(),
  });
}
