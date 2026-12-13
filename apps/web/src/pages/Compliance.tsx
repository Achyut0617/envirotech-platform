import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, RotateCw, Trash2 } from 'lucide-react';
import { api, type Page } from '../lib/api';
import { useAuth } from '../lib/auth';
import { date, daysUntil, titleCase, toInputDate } from '../lib/format';
import { STATUS_TONE, options, useClientOptions, type ComplianceItem } from '../lib/types';
import { Badge, Button, EmptyState, ErrorState, PageHeader, Pagination, SearchBox, Spinner } from '../components/ui';
import { FormModal, useFormState } from '../components/form';
import { confirmAction } from '../components/toast';

const TYPES = ['CONSENT_TO_ESTABLISH', 'CONSENT_TO_OPERATE', 'HAZARDOUS_WASTE_RETURN', 'ENVIRONMENTAL_STATEMENT', 'WATER_CESS_RETURN', 'MONITORING_REPORT', 'FIRE_SAFETY_AUDIT', 'OTHER'] as const;
const TABS = [
  { key: 'OPEN', label: 'Open' },
  { key: 'OVERDUE', label: 'Overdue' },
  { key: 'DUE_SOON', label: 'Due soon' },
  { key: 'DONE', label: 'Done' },
  { key: '', label: 'All' },
];

function dueText(item: ComplianceItem) {
  if (item.state === 'DONE') return titleCase(item.status);
  const d = daysUntil(item.dueDate);
  return d < 0 ? `${-d} days overdue` : d === 0 ? 'Due today' : `in ${d} days`;
}

export default function Compliance() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const clients = useClientOptions();
  const form = useFormState<ComplianceItem>();
  const [tab, setTab] = useState('OPEN');
  const [clientId, setClientId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const write = can('compliance:write');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['compliance', { tab, clientId, search, page }],
    queryFn: () => api<Page<ComplianceItem>>('/compliance', { query: { state: tab, clientId, search, page, pageSize: 50 } }),
    placeholderData: keepPreviousData,
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['compliance'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };

  return (
    <>
      <PageHeader
        title="Compliance & renewals"
        subtitle="Consents, returns and statements for every client. Managers are reminded automatically before each due date."
        actions={write && <Button icon={<Plus className="h-4 w-4" />} onClick={form.create}>Add item</Button>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-slate-200 bg-white p-1">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => { setTab(t.key); setPage(1); }}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === t.key ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{t.label}</button>
          ))}
        </div>
        {clients.length > 0 && (
          <select className="input w-auto" value={clientId} onChange={(e) => { setClientId(e.target.value); setPage(1); }}>
            <option value="">All clients</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search title or reference" />
      </div>

      {isLoading ? <Spinner /> : error ? <ErrorState error={error} retry={refetch} /> : !data?.items.length ? (
        <div className="card"><EmptyState title="Nothing here" hint={tab === 'OVERDUE' ? 'No overdue items. 🎉' : 'Add consent renewals, annual returns and report deadlines for your clients.'} /></div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="bg-slate-50"><tr><th className="table-th">Item</th><th className="table-th">Client</th><th className="table-th">Due</th><th className="table-th">Status</th>{write && <th className="table-th text-right">Actions</th>}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((c) => (
                  <tr key={c.id} className={c.state === 'OVERDUE' ? 'bg-red-50/40' : ''}>
                    <td className="table-td">
                      <p className="font-medium">{c.title}</p>
                      <p className="text-xs text-slate-500">{titleCase(c.type)}{c.authority && ` · ${c.authority}`}{c.referenceNo && ` · Ref ${c.referenceNo}`}</p>
                    </td>
                    <td className="table-td">{c.client.name}</td>
                    <td className="table-td"><p>{date(c.dueDate)}</p><p className="text-xs text-slate-500">{dueText(c)}</p></td>
                    <td className="table-td"><Badge tone={STATUS_TONE[c.state]}>{c.state === 'DONE' ? titleCase(c.status) : titleCase(c.state)}</Badge></td>
                    {write && (
                      <td className="table-td">
                        <div className="flex justify-end gap-1">
                          {c.status === 'PENDING' && (
                            <Button variant="ghost" className="!px-2 text-xs" onClick={async () => (await confirmAction('Mark as submitted?', () => api(`/compliance/${c.id}`, { method: 'PATCH', body: { status: 'SUBMITTED' } }), 'Marked submitted')) && refresh()}>Submitted</Button>
                          )}
                          <Button variant="ghost" className="!px-2 text-xs" icon={<RotateCw className="h-3.5 w-3.5" />} title="Mark done and create next year's item"
                            onClick={async () => (await confirmAction(`Mark "${c.title}" done and create next year's item?`, () => api(`/compliance/${c.id}/renew`, { method: 'POST', body: {} }), 'Renewed for next year')) && refresh()}>Renew</Button>
                          <button className="rounded p-1.5 text-slate-400 hover:bg-slate-100" onClick={() => form.edit(c)} aria-label="Edit"><Pencil className="h-4 w-4" /></button>
                          <button className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Delete"
                            onClick={async () => (await confirmAction(`Delete "${c.title}"?`, () => api(`/compliance/${c.id}`, { method: 'DELETE' }), 'Deleted')) && refresh()}><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pages={data.pages} onPage={setPage} />
        </div>
      )}

      <FormModal
        title={form.record ? 'Edit compliance item' : 'Add compliance item'}
        open={form.open}
        onClose={form.close}
        fields={[
          { name: 'clientId', label: 'Client', type: 'select', required: true, options: clients.map((c) => ({ value: c.id, label: c.name })) },
          { name: 'type', label: 'Type', type: 'select', required: true, options: options(TYPES, titleCase), half: true },
          { name: 'authority', label: 'Authority', placeholder: 'e.g. MPCB', half: true },
          { name: 'title', label: 'Title', required: true, placeholder: 'e.g. Consent to Operate renewal' },
          { name: 'dueDate', label: 'Due date', type: 'date', required: true, half: true },
          { name: 'remindDaysBefore', label: 'Remind days before', type: 'number', half: true, hint: 'Reminders start this many days before the due date' },
          { name: 'referenceNo', label: 'Reference / consent no.', half: true },
          { name: 'status', label: 'Status', type: 'select', required: true, options: options(['PENDING', 'SUBMITTED', 'DONE'], titleCase), half: true },
          { name: 'notes', label: 'Notes', type: 'textarea' },
        ]}
        initial={form.record ? { ...form.record, dueDate: toInputDate(form.record.dueDate) } : { type: 'CONSENT_TO_OPERATE', authority: 'MPCB', remindDaysBefore: 30, status: 'PENDING', clientId: clients[0]?.id }}
        onSubmit={async (v) => {
          if (form.record) await api(`/compliance/${form.record.id}`, { method: 'PATCH', body: v });
          else await api('/compliance', { method: 'POST', body: v });
          refresh();
        }}
      />
    </>
  );
}
