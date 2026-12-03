'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { InkFilter } from '@/lib/ink-filters';

const endpoint = '/api/ink/filters';
const example = `<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"
      crs:Exposure2012="+0.20" crs:Contrast2012="+10" crs:Saturation="+12">
      <crs:Name><rdf:Alt><rdf:li xml:lang="x-default">Soft Light</rdf:li></rdf:Alt></crs:Name>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>`;

export function InkFilterAdmin() {
  const [filters, setFilters] = useState<InkFilter[]>([]);
  const [editing, setEditing] = useState<InkFilter | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [pending, setPending] = useState<'save' | 'delete' | null>(null);
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const busy = pending !== null;

  async function loadFilters(signal?: AbortSignal) {
    setLoading(true);
    setLoadError('');
    try {
      const response = await fetch(endpoint, { cache: 'no-store', signal });
      if (!response.ok) throw new Error();
      setFilters(await response.json());
    } catch {
      if (!signal?.aborted) setLoadError('Could not load the filter library.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void loadFilters(controller.signal);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (editing) nameInput.current?.focus();
  }, [editing]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fallback = editing ? 'Could not rename the filter.' : 'Could not add the filter.';
    setPending('save');
    setStatus(null);
    try {
      const url = editing ? endpoint + '?id=' + encodeURIComponent(editing.id) : endpoint;
      const response = await fetch(url, { method: editing ? 'PATCH' : 'POST', body: new FormData(form), signal: AbortSignal.timeout(30_000) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || fallback);
      setFilters((current) => editing ? current.map((item) => item.id === editing.id ? result : item) : [...current, result]);
      setStatus({ kind: 'success', message: editing ? `Renamed filter to ${result.name}.` : `${result.name} is now available in the booth’s Filter tab.` });
      form.reset();
      setEditing(null);
    } catch (error) {
      setStatus({ kind: 'error', message: error instanceof Error ? error.message : fallback });
    } finally { setPending(null); }
  }

  async function remove(filter: InkFilter) {
    setPending('delete');
    setStatus(null);
    try {
      const response = await fetch(endpoint + '?id=' + encodeURIComponent(filter.id), {
        method: 'DELETE',
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error((await response.json()).error || 'Could not delete the filter.');
      setFilters((current) => current.filter((item) => item.id !== filter.id));
      if (editing?.id === filter.id) setEditing(null);
      setStatus({ kind: 'success', message: `Deleted ${filter.name}.` });
    } catch (error) {
      setStatus({ kind: 'error', message: error instanceof Error ? error.message : 'Could not delete the filter.' });
    } finally { setPending(null); }
  }

  return <section aria-labelledby="add-filter-title" className="mx-auto mt-10 flex w-full max-w-5xl flex-col gap-4 rounded-xl border border-border p-5 sm:p-7">
    <h2 id="add-filter-title" className="m-0 font-serif text-2xl">{editing ? 'Rename filter' : 'Add a filter'}</h2>
    <form key={editing?.id ?? 'upload'} onSubmit={save} className="flex max-w-xl flex-col gap-4">
      <FieldGroup>
        {editing ? <Field>
          <FieldLabel htmlFor="filter-name">Filter name</FieldLabel>
          <Input ref={nameInput} id="filter-name" name="name" maxLength={48} defaultValue={editing.name} required disabled={busy} />
        </Field> : <Field>
          <FieldLabel htmlFor="filter-file">XMP preset file</FieldLabel>
          <Input id="filter-file" name="file" type="file" accept=".xmp" required disabled={busy}
            aria-describedby="filter-file-help" />
          <FieldDescription id="filter-file-help">
            Export a Lightroom or Camera Raw preset as an .xmp file up to 256 KB. The booth approximates exposure, contrast, saturation, and black and white. Other adjustments, such as tone curves and profiles, are skipped.
          </FieldDescription>
        </Field>}
      </FieldGroup>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || loading}>
          {editing ? (pending === 'save' ? 'Saving…' : 'Save name') : (pending === 'save' ? 'Uploading…' : 'Upload filter')}
        </Button>
        {editing ? <Button type="button" variant="outline" disabled={busy} onClick={() => { setEditing(null); setStatus(null); }}>Cancel</Button> :
          <Button variant="outline" asChild><a href={`data:application/rdf+xml;charset=utf-8,${encodeURIComponent(example)}`} download="example-filter.xmp">Download example</a></Button>}
      </div>
    </form>
    {status && <p className={status.kind === 'error' ? 'm-0 text-sm text-destructive' : 'm-0 text-sm'} role={status.kind === 'error' ? 'alert' : 'status'}>{status.message}</p>}
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <h3 className="m-0 font-serif text-xl">Custom filters</h3>
      {(loadError || status?.kind === 'error') && <Button variant="outline" size="sm" disabled={busy || loading}
        onClick={() => { setStatus(null); void loadFilters(); }}>Refresh library</Button>}
    </div>
    {loading && <p role="status" className="m-0 text-sm text-muted-foreground">Loading filters…</p>}
    {loadError && <p role="alert" className="m-0 text-sm text-destructive">{loadError}</p>}
    {!loading && !loadError && filters.length === 0 && <p className="m-0 text-sm text-muted-foreground">No custom filters yet.</p>}
    {filters.length > 0 && <ul className="m-0 list-none divide-y divide-border rounded-lg border border-border p-0">
      {filters.map((filter) => <li key={filter.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
        <span className="min-w-0 break-words text-sm font-medium">{filter.name}</span>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy || loading} aria-label={`Rename ${filter.name}`}
            onClick={() => { setEditing(filter); setStatus(null); }}>Rename</Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="ghost" size="sm" disabled={busy || loading} aria-label={`Delete ${filter.name}`}>Delete</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {filter.name}?</AlertDialogTitle>
                <AlertDialogDescription>This removes the filter from the booth.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => remove(filter)}>Delete filter</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </li>)}
    </ul>}
  </section>;
}
