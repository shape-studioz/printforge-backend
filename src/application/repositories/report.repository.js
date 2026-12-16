/**
 * The report queue, and the moderator actions that close it.
 *
 * `removeContent` and `restoreContent` live here rather than on the content ports
 * because they are a moderator's verbs, not an author's: they carry a reason and a
 * moderator id, and nothing in the posting flow should be able to reach them.
 */
import { definePort } from './define-port.js';

export const ReportRepositoryPort = definePort('ReportRepository', [
  'create',
  'findById',
  'findOpenByReporter',
  'listForModerator',
  'listByReporter',
  'countByTarget',
  'resolve',
  'claim',

  'findTargetOwner',
  'removeContent',
  'restoreContent',
]);
