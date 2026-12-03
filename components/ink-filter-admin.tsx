'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

const example = `<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"
      crs:Exposure2012="+0.20" crs:Contrast2012="+10" crs:Saturation="+12">
      <crs:Name><rdf:Alt><rdf:li xml:lang="x-default">Soft Light</rdf:li></rdf:Alt></crs:Name>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>`;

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
          <FieldLabel htmlFor="filter-file">XMP preset file</FieldLabel>
          <Input id="filter-file" name="file" type="file" accept=".xmp" required disabled={busy}
            aria-describedby="filter-file-help" aria-invalid={status?.kind === 'error'} />
          <FieldDescription id="filter-file-help">
            Export a Lightroom or Camera Raw preset as an .xmp file up to 256 KB. The booth approximates exposure, contrast, saturation, and black and white. Other adjustments, such as tone curves and profiles, are skipped.
          </FieldDescription>
        </Field>
      </FieldGroup>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>{busy ? 'Uploading…' : 'Upload filter'}</Button>
        <Button variant="outline" asChild><a href={`data:application/rdf+xml;charset=utf-8,${encodeURIComponent(example)}`} download="example-filter.xmp">Download example</a></Button>
      </div>
      {status && <p className={status.kind === 'error' ? 'm-0 text-sm text-destructive' : 'm-0 text-sm'} role={status.kind === 'error' ? 'alert' : 'status'}>{status.message}</p>}
    </form>
  </section>;
}
