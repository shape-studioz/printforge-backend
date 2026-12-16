/** Uploaded files, from before the bytes exist until they are swept. */
import { definePort } from './define-port.js';

export const MediaRepositoryPort = definePort('MediaRepository', [
  'create',
  'findById',
  'findByIds',
  'markCommitted',
  'attachToEntity',
  'findForEntity',
  'markDeleted',
  'markDeletedForEntity',
  'findSweepable',
  'countRecentUploads',
]);
