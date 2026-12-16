/** The Postgres side of `ReportRepositoryPort`. */
import { ReportRepositoryPort } from '../../../../application/repositories/report.repository.js';
import { reportDb } from '../data-access/report.db.js';
import { delegate } from './delegate.js';

export function makePostgresReportRepository({ db = reportDb } = {}) {
  return delegate(ReportRepositoryPort, db);
}
