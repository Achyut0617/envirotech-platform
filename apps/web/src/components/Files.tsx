import { useRef, useState } from 'react';
import { FileText, Paperclip, Trash2, Upload } from 'lucide-react';
import { api, openFile } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fileSize } from '../lib/format';
import type { FileObject } from '../lib/types';
import { Button } from './ui';
import { confirmAction, toast } from './toast';

/** List of attached files with upload, open and delete. `target` says what they belong to. */
export function Files({
  files, target, onChange, compact,
}: {
  files: FileObject[];
  target: { projectId?: string; taskId?: string; plantId?: string };
  onChange: () => void;
  compact?: boolean;
}) {
  const { can } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const canWrite = can('files:write');

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    const form = new FormData();
    for (const [k, v] of Object.entries(target)) if (v) form.append(k, v);
    for (const f of Array.from(list)) form.append('files', f);
    setBusy(true);
    try {
      await api('/files', { method: 'POST', body: form });
      toast.success(`${list.length} file(s) uploaded`);
      onChange();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <div>
      {files.length > 0 && (
        <ul className={`divide-y divide-slate-100 ${compact ? '' : 'mb-3 rounded-lg border border-slate-200'}`}>
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <FileText className="h-4 w-4 shrink-0 text-slate-400" />
              <button className="min-w-0 flex-1 truncate text-left text-brand-700 hover:underline" onClick={() => openFile(f.id).catch(toast.error)}>{f.name}</button>
              <span className="shrink-0 text-xs text-slate-400">{fileSize(f.size)}</span>
              {canWrite && (
                <button
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  aria-label={`Delete ${f.name}`}
                  onClick={async () => (await confirmAction(`Delete "${f.name}"?`, () => api(`/files/${f.id}`, { method: 'DELETE' }), 'File deleted')) && onChange()}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canWrite && (
        <>
          <input ref={input} type="file" multiple hidden onChange={(e) => upload(e.target.files)} />
          {compact ? (
            <button className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-brand-700" onClick={() => input.current?.click()} disabled={busy}>
              <Paperclip className="h-3.5 w-3.5" /> {busy ? 'Uploading…' : 'Attach file'}
            </button>
          ) : (
            <Button variant="secondary" icon={<Upload className="h-4 w-4" />} loading={busy} onClick={() => input.current?.click()}>Upload files</Button>
          )}
        </>
      )}
      {!canWrite && files.length === 0 && <p className="text-sm text-slate-500">No files.</p>}
    </div>
  );
}
