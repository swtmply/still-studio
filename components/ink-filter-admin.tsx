'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

const example = JSON.stringify({ name: 'Soft Gold', filter: 'sepia(0.2) brightness(1.06) saturate(1.15)' }, null, 2);

export function InkFilterAdmin() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch('/api/ink/filters', { method: 'POST', body: new FormData(form), signal: AbortSignal.timeout(30_000) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not add the filter.');
      setStatus({ kind: 'success', message: `${result.name} is now available in the booth’s Filter tab.` });
      form.reset();
    } catch (error) {
      setStatus({ kind: 'error', message: error instanceof Error ? error.message : 'Could not add the filter.' });
    } finally { setBusy(false); }
  }

  return <section aria-labelledby="add-filter-title" className="mx-auto mt-10 flex w-full max-w-5xl flex-col gap-4 rounded-xl border border-border p-5 sm:p-7">
    <h2 id="add-filter-title" className="m-0 font-serif text-2xl">Add a filter</h2>
    <form onSubmit={upload} className="flex max-w-xl flex-col gap-4">
      <FieldGroup>
        <Field data-invalid={status?.kind === 'error'}>
          <FieldLabel htmlFor="filter-file">Filter JSON file</FieldLabel>
          <Input id="filter-file" name="file" type="file" accept=".json,application/json" required disabled={busy}
            aria-describedby="filter-file-help" aria-invalid={status?.kind === 'error'} />
          <FieldDescription id="filter-file-help">
            Upload a .json file up to 4 KB with a name and a filter value. Supported effects include brightness, contrast, grayscale, invert, saturate, sepia, and hue-rotate in degrees.
          </FieldDescription>
        </Field>
      </FieldGroup>
      <pre className="m-0 rounded-md bg-muted p-3 text-sm break-all whitespace-pre-wrap">{example}</pre>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>{busy ? 'Uploading…' : 'Upload filter'}</Button>
        <Button variant="outline" asChild><a href={`data:application/json;charset=utf-8,${encodeURIComponent(example)}`} download="example-filter.json">Download example</a></Button>
      </div>
      {status && <p className={status.kind === 'error' ? 'm-0 text-sm text-destructive' : 'm-0 text-sm'} role={status.kind === 'error' ? 'alert' : 'status'}>{status.message}</p>}
    </form>
  </section>;
}
