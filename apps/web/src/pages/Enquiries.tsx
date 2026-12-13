import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, type Page } from '../lib/api';
import { useAuth } from '../lib/auth';
import { date, money, titleCase, toInputDate } from '../lib/format';
import { STATUS_TONE, options, useClientOptions, type Enquiry } from '../lib/types';
import { Badge, Button, EmptyState, ErrorState, PageHeader, Pagination, SearchBox, Spinner } from '../components/ui';
import { FormModal, useFormState } from '../components/form';
import { confirmAction, toast } from '../components/toast';

const STATUSES = ['NEW', 'QUOTED', 'WON', 'LOST'] as const;
const SOURCES = ['INDIAMART', 'JUSTDIAL', 'WEBSITE', 'REFERRAL', 'PHONE', 'OTHER'] as const;
const sourceLabel = (s: string) => ({ INDIAMART: 'IndiaMART', JUSTDIAL: 'Justdial' } as Record<string, string>)[s] ?? titleCase(s);

export default function Enquiries() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const clients = useClientOptions();
  const form = useFormState<Enquiry>();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const write = can('enquiries:write');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['enquiries', { status, search, page }],
    queryFn: () => api<Page<Enquiry> & { summary: { status: string; count: number; value: number }[] }>('/enquiries', { query: { status, search, page } }),
    placeholderData: keepPreviousData,
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['enquiries'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const summary = (s: string) => data?.summary.find((x) => x.status === s);
  const won = summary('WON')?.count ?? 0;
  const lost = summary('LOST')?.count ?? 0;

  return (
    <>
      <PageHeader
        title="Enquiries"
        subtitle={won + lost > 0 ? `Win rate ${Math.round((won / (won + lost)) * 100)}% (${won} won, ${lost} lost)` : 'Track every lead from first call to won or lost'}
        actions={write && <Button icon={<Plus className="h-4 w-4" />} onClick={form.create}>New enquiry</Button>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {STATUSES.map((s) => (
          <button key={s} onClick={() => { setStatus(status === s ? '' : s); setPage(1); }}
            className={`card p-3 text-left transition hover:shadow-md ${status === s ? 'ring-2 ring-brand-500' : ''}`}>
            <div className="flex items-center justify-between"><Badge tone={STATUS_TONE[s]}>{titleCase(s)}</Badge><span className="text-xl font-bold">{summary(s)?.count ?? 0}</span></div>
            <p className="mt-1 text-xs text-slate-500">{money(summary(s)?.value ?? 0)}</p>
          </button>
        ))}
      </div>
      <div className="mb-4"><SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search title or contact" /></div>

      {isLoading ? <Spinner /> : error ? <ErrorState error={error} retry={refetch} /> : !data?.items.length ? (
        <div className="card"><EmptyState title="No enquiries" hint="Log leads from IndiaMART, Justdial, calls and referrals here." /></div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="bg-slate-50"><tr><th className="table-th">Enquiry</th><th className="table-th">Source</th><th className="table-th">Quote</th><th className="table-th">Follow up</th><th className="table-th">Status</th>{write && <th className="table-th" />}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((e) => {
                  const due = e.followUpDate && (e.status === 'NEW' || e.status === 'QUOTED') && new Date(e.followUpDate) <= new Date();
                  return (
                    <tr key={e.id}>
                      <td className="table-td">
                        <p className="font-medium">{e.title}</p>
                        <p className="text-xs text-slate-500">{[e.client?.name ?? e.contactName, e.contactPhone, e.service, e.capacityKld && `${e.capacityKld} KLD`].filter(Boolean).join(' · ')}</p>
                      </td>
                      <td className="table-td text-sm">{sourceLabel(e.source)}</td>
                      <td className="table-td">{money(e.quoteAmount)}</td>
                      <td className={`table-td text-sm ${due ? 'font-semibold text-red-600' : ''}`}>{date(e.followUpDate)}</td>
                      <td className="table-td"><Badge tone={STATUS_TONE[e.status]}>{titleCase(e.status)}</Badge></td>
                      {write && (
                        <td className="table-td">
                          <div className="flex justify-end gap-1">
                            {e.projectId ? (
                              <Link to={`/projects/${e.projectId}`} className="whitespace-nowrap px-2 text-xs text-brand-700 hover:underline">Open project</Link>
                            ) : e.status === 'WON' && can('projects:write') && (
                              <Button variant="ghost" className="!px-2 text-xs" icon={<ArrowRightCircle className="h-4 w-4" />} onClick={() => api<{ id: string }>(`/enquiries/${e.id}/convert`, { method: 'POST' })
                                .then((p) => { refresh(); navigate(`/projects/${p.id}`); })
                                .catch(toast.error)}>Make project</Button>
                            )}
                            <button className="rounded p-1.5 text-slate-400 hover:bg-slate-100" onClick={() => form.edit(e)} aria-label="Edit"><Pencil className="h-4 w-4" /></button>
                            <button className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Delete"
                              onClick={async () => (await confirmAction(`Delete "${e.title}"?`, () => api(`/enquiries/${e.id}`, { method: 'DELETE' }), 'Deleted')) && refresh()}><Trash2 className="h-4 w-4" /></button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pages={data.pages} onPage={setPage} />
        </div>
      )}

      <FormModal
        title={form.record ? 'Edit enquiry' : 'New enquiry'}
        open={form.open}
        onClose={form.close}
        fields={[
          { name: 'title', label: 'What do they need?', required: true, placeholder: 'e.g. 50 KLD STP for housing project' },
          { name: 'clientId', label: 'Existing client', type: 'select', options: clients.map((c) => ({ value: c.id, label: c.name })), half: true },
          { name: 'source', label: 'Source', type: 'select', required: true, options: options(SOURCES, sourceLabel), half: true },
          { name: 'contactName', label: 'Contact name', half: true },
          { name: 'contactPhone', label: 'Contact phone', type: 'tel', half: true },
          { name: 'service', label: 'Service', placeholder: 'ETP, STP, stack monitoring…', half: true },
          { name: 'capacityKld', label: 'Capacity (KLD)', type: 'number', half: true },
          { name: 'status', label: 'Status', type: 'select', required: true, options: options(STATUSES, titleCase), half: true },
          { name: 'quoteAmount', label: 'Quote amount (₹)', type: 'number', half: true },
          { name: 'followUpDate', label: 'Follow-up date', type: 'date', half: true },
          { name: 'notes', label: 'Notes', type: 'textarea' },
        ]}
        initial={form.record ? { ...form.record, clientId: form.record.clientId ?? '', followUpDate: toInputDate(form.record.followUpDate) } : { source: 'INDIAMART', status: 'NEW' }}
        onSubmit={async (v) => {
          if (form.record) await api(`/enquiries/${form.record.id}`, { method: 'PATCH', body: v });
          else await api('/enquiries', { method: 'POST', body: v });
          refresh();
        }}
      />
    </>
  );
}
