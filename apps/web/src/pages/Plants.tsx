import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, type Page } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dateTime } from '../lib/format';
import { PARAM_LABELS, options, useClientOptions, type Plant } from '../lib/types';
import { Badge, Button, EmptyState, ErrorState, PageHeader, Pagination, SearchBox, Spinner } from '../components/ui';
import { FormModal, type FieldDef } from '../components/form';

export const PLANT_TYPES = ['ETP', 'STP', 'WTP', 'RO', 'ZLD', 'OTHER'] as const;

export const plantFields = (clients: { id: string; name: string }[]): FieldDef[] => [
  { name: 'name', label: 'Plant name', required: true, placeholder: 'e.g. Green Valley STP' },
  { name: 'type', label: 'Type', type: 'select', required: true, options: options(PLANT_TYPES, (v) => v), half: true },
  { name: 'capacityKld', label: 'Capacity (KLD)', type: 'number', half: true },
  { name: 'clientId', label: 'Client', type: 'select', options: clients.map((c) => ({ value: c.id, label: c.name })), half: true },
  { name: 'location', label: 'Location', half: true },
];

export default function Plants() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const clients = useClientOptions();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['plants', { search, page }],
    queryFn: () => api<Page<Plant>>('/om/plants', { query: { search, page } }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Plant O&M"
        subtitle="Treatment plants under operation & maintenance. Enter daily readings; values outside limits are flagged."
        actions={can('plants:write') && <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>Add plant</Button>}
      />
      <div className="mb-4"><SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search plants" /></div>

      {isLoading ? <Spinner /> : error ? <ErrorState error={error} retry={refetch} /> : !data?.items.length ? (
        <div className="card"><EmptyState title="No plants yet" hint="Add each ETP / STP your team operates or maintains." /></div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.items.map((p) => {
              const stale = !p.lastReading || Date.now() - new Date(p.lastReading.takenAt).getTime() > 36 * 3_600_000;
              return (
                <Link key={p.id} to={`/plants/${p.id}`} className="card block p-4 transition hover:shadow-md">
                  <div className="flex items-start justify-between gap-2">
                    <div><p className="font-semibold">{p.name}</p><p className="text-xs text-slate-500">{p.client?.name ?? 'No client'}{p.location && ` · ${p.location}`}</p></div>
                    <Badge tone="blue">{p.type}{p.capacityKld ? ` · ${p.capacityKld} KLD` : ''}</Badge>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs">
                    {p.lastFlags?.length ? p.lastFlags.map((f) => <Badge key={f.param} tone="red">{PARAM_LABELS[f.param]}: {f.value}</Badge>)
                      : p.lastReading ? <Badge tone="green">Within limits</Badge> : null}
                    {stale && <Badge tone="yellow">No reading today</Badge>}
                  </div>
                  <p className="mt-3 text-xs text-slate-400">Last reading: {p.lastReading ? dateTime(p.lastReading.takenAt) : 'never'}</p>
                </Link>
              );
            })}
          </div>
          <div className="card mt-4"><Pagination page={data.page} pages={data.pages} onPage={setPage} /></div>
        </>
      )}

      <FormModal
        title="Add plant"
        open={creating}
        onClose={() => setCreating(false)}
        fields={plantFields(clients)}
        initial={{ type: 'ETP' }}
        successMessage="Plant added"
        onSubmit={async (v) => {
          const p = await api<{ id: string }>('/om/plants', { method: 'POST', body: v });
          navigate(`/plants/${p.id}`);
        }}
      />
    </>
  );
}
