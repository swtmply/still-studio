import { BlobPreconditionFailedError } from '@vercel/blob';
import { hasAdminSession } from '@/lib/ink-admin';
import { NO_STORE, sameOrigin } from '@/lib/ink-blob';
import { addInkFilter, FILTER_FILE_MAX_BYTES, parseInkFilter, readInkFilters, setInkFilterName } from '@/lib/ink-filters';
import { errorResponse, readForm, shareError } from '@/lib/shares';

async function requireAdmin(request: Request) {
  sameOrigin(request);
  if (!await hasAdminSession()) throw shareError('Unlock the dashboard to manage filters.', 401);
}

function filterError(error: unknown) {
  return errorResponse(error instanceof BlobPreconditionFailedError
    ? shareError('The filter library changed. Refresh the library and try again.', 409)
    : error);
}

export async function GET() {
  try {
    const { filters } = await readInkFilters();
    return Response.json(filters, { headers: NO_STORE });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const form = await readForm(request);
    const file = form.get('file');
    if (!(file instanceof File) || !/\.xmp$/i.test(file.name) || !file.size || file.size > FILTER_FILE_MAX_BYTES) {
      throw shareError('Upload an XMP preset up to 256 KB.');
    }
    const filter = await addInkFilter(parseInkFilter(await file.text(), file.name));
    return Response.json(filter, { status: 201, headers: NO_STORE });
  } catch (error) { return filterError(error); }
}

export async function PATCH(request: Request) {
  try {
    await requireAdmin(request);
    const id = new URL(request.url).searchParams.get('id');
    const form = await readForm(request);
    const input = form.get('name');
    const name = typeof input === 'string' ? input.trim() : '';
    if (!name || name.length > 48) throw shareError('Use a filter name of 1 to 48 characters.');
    const filter = await setInkFilterName(id, name);
    return Response.json(filter, { headers: NO_STORE });
  } catch (error) { return filterError(error); }
}

export async function DELETE(request: Request) {
  try {
    await requireAdmin(request);
    const id = new URL(request.url).searchParams.get('id');
    await setInkFilterName(id, null);
    return new Response(null, { status: 204, headers: NO_STORE });
  } catch (error) { return filterError(error); }
}
