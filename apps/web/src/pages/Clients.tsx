import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Phone, Plus, Trash2 } from 'lucide-react';
import { api, type Page } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Client } from '../lib/types';
import { Button, EmptyState, ErrorState, PageHeader, Pagination, SearchBox, Spinner } from '../components/ui';
import { FormModal, useFormState } from '../components/form';
import { confirmAction } from '../components/toast';

export default function Clients() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const form = useFormState<Client>();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const write = can('clients:write');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['clients', { search, page }],
    queryFn: () => api<Page<Client>>('/clients', { query: { search, page } }),
    placeholderData: keepPreviousData,
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['clients'] });
    qc.invalidateQueries({ queryKey: ['client-options'] });
  };

  return (
    <>
      <PageHeader title="Clients" subtitle="Companies, societies and hospitals you work for" actions={write && <Button icon={<Plus className="h-4 w-4" />} onClick={form.create}>Add client</Button>} />
      <div className="mb-4"><SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search name or contact" /></div>

      {isLoading ? <Spinner /> : error ? <ErrorState error={error} retry={refetch} /> : !data?.items.length ? (
        <div className="card"><EmptyState title="No clients yet" hint="Add your clients to link projects, plants and compliance dates to them." /></div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="bg-slate-50"><tr><th className="table-th">Client</th><th className="table-th">Contact</th><th className="table-th">Industry</th><th className="table-th">Linked</th>{write && <th className="table-th" />}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((c) => (
                  <tr key={c.id}>
                    <td className="table-td"><p className="font-medium">{c.name}</p><p className="text-xs text-slate-500">{c.address}</p></td>
                    <td className="table-td text-sm">
                      <p>{c.contactPerson ?? '—'}</p>
                      {c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 text-xs text-brand-700"><Phone className="h-3 w-3" />{c.phone}</a>}
                      {c.email && <p className="text-xs text-slate-500">{c.email}</p>}
                    </td>
                    <td className="table-td text-sm">{c.industry ?? '—'}</td>
                    <td className="table-td text-xs text-slate-500">{c._count?.projects} projects · {c._count?.plants} plants · {c._count?.compliance} compliance</td>
                    {write && (
                      <td className="table-td">
                        <div className="flex justify-end gap-1">
                          <button className="rounded p-1.5 text-slate-400 hover:bg-slate-100" onClick={() => form.edit(c)} aria-label="Edit"><Pencil className="h-4 w-4" /></button>
                          <button className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Delete"
                            onClick={async () => (await confirmAction(`Delete "${c.name}"? Its compliance items are deleted too; projects and plants are kept without a client.`, () => api(`/clients/${c.id}`, { method: 'DELETE' }), 'Client deleted')) && refresh()}>
                            <Trash2 className="h-4 w-4" />
                          </button>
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
        title={form.record ? 'Edit client' : 'Add client'}
        open={form.open}
        onClose={form.close}
        fields={[
          { name: 'name', label: 'Name', required: true },
          { name: 'contactPerson', label: 'Contact person', half: true },
          { name: 'phone', label: 'Phone', type: 'tel', half: true },
          { name: 'email', label: 'Email', type: 'email', half: true },
          { name: 'industry', label: 'Industry', placeholder: 'Pharma, textile, hospital, society…', half: true },
          { name: 'address', label: 'Address', type: 'textarea' },
          { name: 'notes', label: 'Notes', type: 'textarea' },
        ]}
        initial={form.record as Record<string, unknown> | undefined}
        onSubmit={async (v) => {
          if (form.record) await api(`/clients/${form.record.id}`, { method: 'PATCH', body: v });
          else await api('/clients', { method: 'POST', body: v });
          refresh();
        }}
      />
    </>
  );
}
