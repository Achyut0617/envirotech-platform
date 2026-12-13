import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../lib/api';
import { Button, Modal } from './ui';
import { toast } from './toast';

// Every create/edit form in the app is described as a list of fields.
// Adding a field to a form = adding one line to its `fields` array.

export interface FieldDef {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'tel' | 'password' | 'number' | 'date' | 'datetime-local' | 'textarea' | 'select' | 'checkbox';
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  hint?: string;
  half?: boolean; // two fields per row on wider screens
  step?: string;
}

type Values = Record<string, unknown>;

function toPayload(fields: FieldDef[], values: Values) {
  const out: Values = {};
  for (const f of fields) {
    const v = values[f.name];
    if (f.type === 'number') out[f.name] = v === '' || v == null ? null : Number(v);
    else if (f.type === 'checkbox') out[f.name] = !!v;
    else if (f.type === 'datetime-local') out[f.name] = v ? new Date(String(v)).toISOString() : null;
    else out[f.name] = v ?? '';
  }
  return out;
}

export function FormModal({
  title, open, onClose, fields, initial, onSubmit, submitLabel = 'Save', successMessage = 'Saved',
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  fields: FieldDef[];
  initial?: Values;
  onSubmit: (payload: Values) => Promise<unknown>;
  submitLabel?: string;
  successMessage?: string;
}) {
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const start: Values = {};
    for (const f of fields) start[f.name] = initial?.[f.name] ?? (f.type === 'checkbox' ? false : '');
    setValues(start);
    setErrors({});
    setFormError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (name: string, value: unknown) => {
    setValues((v) => ({ ...v, [name]: value }));
    if (errors[name]) setErrors(({ [name]: _removed, ...rest }) => rest);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    try {
      await onSubmit(toPayload(fields, values));
      toast.success(successMessage);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.details?.length) {
        setErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
        setFormError('Please fix the highlighted fields.');
      } else {
        setFormError(err instanceof Error ? err.message : 'Could not save');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={title} open={open} onClose={onClose} wide={fields.length > 6}>
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        {fields.map((f) => (
          <div key={f.name} className={f.half ? '' : 'sm:col-span-2'}>
            {f.type === 'checkbox' ? (
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-600" checked={!!values[f.name]} onChange={(e) => set(f.name, e.target.checked)} />
                {f.label}
              </label>
            ) : (
              <>
                <label className="label" htmlFor={`f-${f.name}`}>
                  {f.label} {f.required && <span className="text-red-500">*</span>}
                </label>
                {f.type === 'textarea' ? (
                  <textarea id={`f-${f.name}`} className="input min-h-[80px]" value={String(values[f.name] ?? '')} placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} />
                ) : f.type === 'select' ? (
                  <select id={`f-${f.name}`} className="input" value={String(values[f.name] ?? '')} onChange={(e) => set(f.name, e.target.value)}>
                    {!f.required && <option value="">—</option>}
                    {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : (
                  <input
                    id={`f-${f.name}`}
                    className="input"
                    type={f.type ?? 'text'}
                    step={f.step ?? (f.type === 'number' ? 'any' : undefined)}
                    value={String(values[f.name] ?? '')}
                    placeholder={f.placeholder}
                    onChange={(e) => set(f.name, e.target.value)}
                  />
                )}
              </>
            )}
            {errors[f.name] ? <p className="mt-1 text-xs text-red-600">{errors[f.name]}</p> : f.hint && <p className="mt-1 text-xs text-slate-500">{f.hint}</p>}
          </div>
        ))}
        {formError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">{formError}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{submitLabel}</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Small hook for the common "open a form for new / for this record" pattern. */
export function useFormState<T>() {
  const [state, setState] = useState<{ open: boolean; record?: T }>({ open: false });
  return {
    open: state.open,
    record: state.record,
    create: () => setState({ open: true }),
    edit: (record: T) => setState({ open: true, record }),
    close: () => setState({ open: false }),
  };
}
