/**
 * The controller layer's composition root.
 *
 * Each group is handed only its own use cases, so a media controller cannot reach into
 * auth by accident.
 */
import { makeAuthControllers } from './auth/index.js';
import { makeProfileControllers } from './profile/index.js';
import { makeCatalogControllers } from './catalog/index.js';
import { makeMediaControllers } from './media/index.js';
import { makeHealthControllers } from './health/index.js';

export function makeControllers({ useCases, checkDatabase, config }) {
  return {
    auth: makeAuthControllers({ useCases: useCases.auth }),
    profile: makeProfileControllers({ useCases: useCases.profile }),
    catalog: makeCatalogControllers({ useCases: useCases.catalog }),
    media: makeMediaControllers({ useCases: useCases.media }),
    health: makeHealthControllers({ checkDatabase, config }),
  };
}
