/**
 * Communities and their membership.
 *
 * Membership lives on this port rather than on its own because every read of a
 * community needs it in the same breath — "here is the room, and here is where you
 * stand in it". Two ports would mean two round trips to render one header.
 */
import { definePort } from './define-port.js';

export const CommunityRepositoryPort = definePort('CommunityRepository', [
  'create',
  'findById',
  'findBySlug',
  'update',
  'softDelete',
  'list',
  'listForUser',
  'isSlugTaken',

  'getMembership',
  'addMember',
  'setMembership',
  'removeMember',
  'listMembers',
  'countOwners',

  'adjustCounters',
]);
