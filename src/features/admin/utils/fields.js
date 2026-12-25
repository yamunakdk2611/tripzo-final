import { toDateTimeLocal } from '@/lib/format';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const options = (...values) => values.map((value) => ({ value, label: value }));

const isShown = (field, values, mode) => {
  if (field.createOnly && mode !== 'create') return false;
  if (field.editOnly && mode !== 'edit') return false;
  return field.show ? field.show(values) : true;
};

export function visibleFields(fields, values, mode) {
  return fields.filter((field) => isShown(field, values, mode));
}

/** Form values for a row (edit) or for a blank record (create). */
export function initialValues(fields, row, defaults = {}) {
  const values = {};
  for (const field of fields) {
    const raw = row ? (field.fromRow ? field.fromRow(row) : row[field.name]) : defaults[field.name];
    if (field.type === 'checkbox') values[field.name] = row ? Boolean(raw) : Boolean(raw ?? false);
    else if (field.type === 'days') values[field.name] = parseDays(raw);
    else if (field.type === 'datetime-local') values[field.name] = toDateTimeLocal(raw);
    else if (raw === null || raw === undefined) values[field.name] = '';
    else values[field.name] = String(raw);
  }
  return values;
}

function parseDays(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Request body for a form. Empty optional values are omitted so the API applies its own defaults, except
 * `clearable` fields on an edit: the API keeps those when omitted, so emptying one is sent as null.
 */
export function buildPayload(fields, values, mode) {
  const payload = {};
  for (const field of visibleFields(fields, values, mode)) {
    const value = values[field.name];
    if (field.clearable && mode === 'edit' && String(value ?? '').trim() === '') payload[field.name] = null;
    else if (field.type === 'checkbox') payload[field.name] = Boolean(value);
    else if (field.type === 'days') payload[field.name] = value || [];
    else if (field.type === 'number' || field.numeric) {
      if (value === '' || value === null || value === undefined) continue;
      payload[field.name] = Number(value);
    } else {
      const text = typeof value === 'string' ? value.trim() : value;
      if (text === '' || text === null || text === undefined) continue;
      payload[field.name] = text;
    }
  }
  return payload;
}
