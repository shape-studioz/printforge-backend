/**
 * A small RFC-4180 reader, so the seed does not pull a dependency for three files.
 * Handles quoted fields, embedded commas, doubled quotes and CRLF.
 */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Header row becomes object keys; every value is trimmed. */
export function parseCsvRecords(text) {
  const rows = parseCsv(text);
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cells) => {
    const record = {};
    header.forEach((key, index) => {
      record[key] = (cells[index] ?? '').trim();
    });
    return record;
  });
}

/**
 * The exact normalisation the Android app applies when it builds `searchIndex`
 * (`Csv.normalise` in `data/csv/Csv.kt`): hyphens, underscores and tabs become spaces,
 * runs of space collapse, everything lowercases.
 *
 * It has to match character for character — if it drifts, a search typed on the phone
 * against its bundled CSV returns different rows than the same search against the API,
 * and nobody would guess why.
 */
export function normaliseSearch(raw) {
  let out = '';
  let lastWasSpace = true;
  for (const ch of String(raw)) {
    const c = ch === '-' || ch === '_' || ch === ' ' || ch === '\t' ? ' ' : ch.toLowerCase();
    if (c === ' ') {
      if (!lastWasSpace) out += ' ';
      lastWasSpace = true;
    } else {
      out += c;
      lastWasSpace = false;
    }
  }
  return out.trim();
}
