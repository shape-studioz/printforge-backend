/** `/v1/media`. */
import { Router } from 'express';
import { asyncHandler } from '../../shared/http/index.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, optionalAuth } from '../../middleware/auth.js';
import { uploadLimiter } from '../../middleware/rateLimit.js';
import { mediaController } from './media.controller.js';
import { createUploadBody, commitUploadBody, mediaIdParam } from './media.schema.js';

const router = Router();

router.post(
  '/uploads',
  requireAuth,
  uploadLimiter,
  validate({ body: createUploadBody }),
  asyncHandler(mediaController.createUpload),
);

router.post(
  '/uploads/:mediaId/commit',
  requireAuth,
  validate({ params: mediaIdParam, body: commitUploadBody }),
  asyncHandler(mediaController.commitUpload),
);

router.get('/:mediaId', optionalAuth, validate({ params: mediaIdParam }), asyncHandler(mediaController.get));
router.delete('/:mediaId', requireAuth, validate({ params: mediaIdParam }), asyncHandler(mediaController.remove));

export default router;
