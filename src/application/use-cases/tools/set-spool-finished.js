/**
 * Mark a spool done, or put it back on the shelf.
 *
 * Separate from usage because "finished" and "empty" are not the same thing: a spool
 * with 30 g left can be finished (the tail is unusable), and one that reads zero because
 * of a bad estimate can be reopened.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { toolsMapper } from '../../mappers/index.js';

export function makeSetSpoolFinished({ spoolRepository }) {
  return withDomainErrors(async function setSpoolFinished({ spoolId, userId, finished }) {
    const updated = await spoolRepository.setFinished({ spoolId, userId, finished });
    if (!updated) throw new NotFoundError('Spool');
    return toolsMapper.toApiSpool(await spoolRepository.findById(spoolId, userId));
  });
}
