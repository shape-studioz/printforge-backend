/**
 * Gives every request an id, echoes it in `X-Request-Id`, and puts it in async-local
 * storage so every log line and every error body can carry it. When a user reports
 * "it failed at 3pm", that id is the entire investigation.
 */
import { randomUUID } from 'node:crypto';
import { requestContext } from '../shared/logger/index.js';

const SAFE_ID = /^[A-Za-z0-9_.:-]{1,128}$/;

export function requestId(req, res, next) {
  const incoming = req.get('x-request-id');
  const id = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
  req.id = id;
  res.setHeader('X-Request-Id', id);
  requestContext.run({ requestId: id }, () => next());
}
