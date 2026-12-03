import { BlobPreconditionFailedError } from '@vercel/blob';
import { hasAdminSession } from '@/lib/ink-admin';
import { NO_STORE, sameOrigin } from '@/lib/ink-blob';
import { addInkFilter, FILTER_FILE_MAX_BYTES, parseInkFilter, readInkFilters } from '@/lib/ink-filters';
import { errorResponse, readForm, shareError } from '@/lib/shares';

export async function GET() {
  try {
    const { filters } = await readInkFilters();
    return Response.json(filters, { headers: NO_STORE });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    if (!await hasAdminSession()) throw shareError('Unlock the dashboard to add filters.', 401);
    const form = await readForm(request);
    const file = form.get('file');
    if (!(file instanceof File) || !/\.json$/i.test(file.name) || !file.size || file.size > FILTER_FILE_MAX_BYTES) {
      throw shareError('Upload a JSON file up to 4 KB.');
    }
    let input: unknown;
    try { input = JSON.parse(await file.text()); }
    catch { throw shareError('The file is not valid JSON. Use the example shown on the dashboard.'); }
    const filter = await addInkFilter(parseInkFilter(input));
    return Response.json(filter, { status: 201, headers: NO_STORE });
  } catch (error) {
    return errorResponse(error instanceof BlobPreconditionFailedError
      ? shareError('The filter library changed. Try the upload again.', 409)
      : error);
  }
}
