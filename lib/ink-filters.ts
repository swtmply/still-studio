import { BlobNotFoundError, get, put } from '@vercel/blob';
import { SaxesParser } from 'saxes';
import { shareError } from './shares';

export type InkFilter = { id: string; name: string; value: string };
export const FILTER_FILE_MAX_BYTES = 256 * 1024;
const FILTER_PATH = 'ink/filters.json';
const FILTER_LIMIT = 24;
const CAMERA_RAW = 'http://ns.adobe.com/camera-raw-settings/1.0/';
const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';

export function parseInkFilter(xml: string, filename: string) {
  const settings = new Map<string, string>();
  const parser = new SaxesParser({ xmlns: true });
  const stack: { uri: string; local: string }[] = [];
  let text = '';
  let localizedName = '';
  parser.on('doctype', () => { throw shareError('XMP files must not contain a document type declaration.'); });
  parser.on('error', () => { throw shareError('The file is not valid XMP XML.'); });
  parser.on('opentag', (tag) => {
    if (tag.uri === RDF && tag.local === 'Description') {
      for (const attribute of Object.values(tag.attributes)) {
        if (attribute.uri === CAMERA_RAW) settings.set(attribute.local, attribute.value.trim());
      }
    }
    stack.push(tag);
    text = '';
  });
  parser.on('text', (value) => { text += value; });
  parser.on('cdata', (value) => { text += value; });
  parser.on('closetag', (tag) => {
    stack.pop();
    const parent = stack.at(-1);
    const grandparent = stack.at(-2);
    const value = text.trim();
    if (value && tag.uri === CAMERA_RAW && parent?.uri === RDF && parent.local === 'Description') {
      settings.set(tag.local, value);
    }
    if (value && tag.uri === RDF && tag.local === 'li' && parent?.uri === RDF && parent.local === 'Alt'
      && grandparent?.uri === CAMERA_RAW && grandparent.local === 'Name') {
      if (!localizedName || tag.attributes['xml:lang']?.value === 'x-default') localizedName = value;
    }
    text = '';
  });
  parser.write(xml).close();

  function number(key: string, limit: number, legacyKey?: string) {
    const raw = settings.get(key) ?? (legacyKey && settings.get(legacyKey));
    if (raw === undefined || raw === '') return 0;
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) throw shareError(`The XMP has an invalid ${key} value.`);
    return Math.max(-limit, Math.min(limit, Number(raw)));
  }

  // shortcut: approximate global Lightroom adjustments with canvas filters. Use a color pipeline if full preset fidelity is needed.
  const exposure = number('Exposure2012', 5, 'Exposure');
  const contrast = number('Contrast2012', 100, 'Contrast');
  const saturation = number('Saturation', 100);
  const grayscale = /^(?:true|1)$/i.test(settings.get('ConvertToGrayscale') ?? '');
  const functions = [];
  if (exposure) functions.push(`brightness(${(2 ** exposure).toFixed(4)})`);
  if (contrast) functions.push(`contrast(${(1 + contrast / 100).toFixed(2)})`);
  if (grayscale) functions.push('grayscale(1)');
  else if (saturation) functions.push(`saturate(${(1 + saturation / 100).toFixed(2)})`);
  if (!functions.length) throw shareError('Use an XMP preset with an exposure, contrast, saturation, or black-and-white adjustment.');

  const name = (localizedName || settings.get('Name') || filename.replace(/\.xmp$/i, '').trim() || 'Imported preset').slice(0, 48);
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
