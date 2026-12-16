/** One row of numbers per person, behind the cost calculator. */
import { definePort } from './define-port.js';

export const CostDefaultsRepositoryPort = definePort('CostDefaultsRepository', ['get', 'upsert']);
