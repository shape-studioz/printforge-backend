/** The media group's composition root. */
import { makeCreateUpload } from './create-upload.js';
import { makeCommitUpload } from './commit-upload.js';
import { makeGetMedia } from './get-media.js';
import { makeDeleteMedia } from './delete-media.js';
import { makeAttachMedia } from './attach-media.js';
import { makeListEntityMedia } from './list-entity-media.js';
import { makeRemoveEntityMedia } from './remove-entity-media.js';
import { makeSweepAbandonedMedia } from './sweep-abandoned-media.js';

export function makeMediaUseCases({ mediaRepository, auditRepository, storage, clock, limits, bucketName, logger }) {
  return {
    createUpload: makeCreateUpload({ mediaRepository, auditRepository, storage, clock, limits, bucketName }),
    commitUpload: makeCommitUpload({ mediaRepository, auditRepository, storage, limits }),
    getMedia: makeGetMedia({ mediaRepository, storage }),
    deleteMedia: makeDeleteMedia({ mediaRepository, auditRepository, storage }),
    attachMedia: makeAttachMedia({ mediaRepository, storage }),
    listEntityMedia: makeListEntityMedia({ mediaRepository, storage }),
    removeEntityMedia: makeRemoveEntityMedia({ mediaRepository, storage }),
    sweepAbandonedMedia: makeSweepAbandonedMedia({ mediaRepository, storage, logger }),
    // Not a use case: the storage adapter's URL builder, for groups that put a picture on
    // a listing row (a feed card's cover) without loading media rows one by one.
    publicUrl: (objectPath) => storage.publicUrl(objectPath),
  };
}
