/**
 * Add a machine.
 *
 * Adding the same model twice is "add another" — a second row, not a quantity bump —
 * because an A1 with a 0.4 nozzle and an A1 with a 0.6 are different machines to
 * whoever is answering your question. The app already behaves this way.
 */
import { NotFoundError, BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';

const MAX_PRINTER_ROWS = 50;

export function makeAddOwnedPrinter({ userRepository, catalogRepository, listOwnedPrinters }) {
  return withDomainErrors(async function addOwnedPrinter({ userId, printerId, displayName, nozzleMm, quantity }) {
    const printer = await catalogRepository.findPrinterById(printerId);
    if (!printer || !printer.is_active) throw new NotFoundError('Printer');

    const existing = await userRepository.listOwnedPrinters(userId);
    if (existing.length >= MAX_PRINTER_ROWS) {
      throw new BadRequestError(`You can list up to ${MAX_PRINTER_ROWS} machines.`, 'TOO_MANY_PRINTERS');
    }

    await userRepository.addOwnedPrinter({ userId, printerId, displayName, nozzleMm, quantity });
    return listOwnedPrinters({ userId });
  });
}

export { MAX_PRINTER_ROWS };
