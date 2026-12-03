import { BlobNotFoundError, get, put } from '@vercel/blob';
import { shareError } from './shares';

export type InkFilter = { id: string; name: string; value: string };
export const FILTER_FILE_MAX_BYTES = 4096;
const FILTER_PATH = 'ink/filters.json';
const FILTER_LIMIT = 24;
const amount = /^(?:brightness|contrast|grayscale|invert|saturate|sepia)\((?:\d{1,3}(?:\.\d{1,4})?|\.\d{1,4})%?\)$/;
const angle = /^hue-rotate\(-?(?:\d{1,3}(?:\.\d{1,4})?|\.\d{1,4})deg\)$/;

export function parseInkFilter(input: unknown) {
  if (!input || typeof input !== 'object' || !('name' in input) || !('filter' in input) ||
      typeof input.name !== 'string' || typeof input.filter !== 'string') {
    throw shareError('The JSON file needs a name and a filter value.');
  }
  const name = input.name.trim();
  if (!name || name.length > 48) throw shareError('Use a filter name of 1 to 48 characters.');
  const functions = input.filter.trim().split(/\s+/);
  if (functions.length > 8 || !functions.every((item) => amount.test(item) || angle.test(item))) {
    throw shareError('Use up to eight supported color functions, such as sepia(0.2) brightness(1.06).');
  }
  return { name, value: functions.join(' ') };
}

export async function readInkFilters(): Promise<{ filters: InkFilter[]; etag?: string }> {
  try {
    const blob = await get(FILTER_PATH, { access: 'private', useCache: false });
    if (blob?.statusCode === 200) {
      return { filters: await new Response(blob.stream).json(), etag: blob.blob.etag };
    }
  } catch (error) {
    if (!(error instanceof BlobNotFoundError)) throw error;
  }
  return { filters: [] };
}

export async function addInkFilter(input: Pick<InkFilter, 'name' | 'value'>) {
  const { filters, etag } = await readInkFilters();
  if (filters.some((item) => item.name.toLowerCase() === input.name.toLowerCase())) {
    throw shareError('A custom filter with that name already exists.', 409);
  }
  if (filters.length >= FILTER_LIMIT) throw shareError('The custom filter library is full.', 409);
  const filter = { ...input, id: `custom-${crypto.randomUUID()}` };
  await put(FILTER_PATH, JSON.stringify([...filters, filter]), {
    access: 'private',
    contentType: 'application/json',
    allowOverwrite: Boolean(etag),
    ifMatch: etag,
  });
  return filter;
}
