import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download, Plus } from 'lucide-react';
import { api, download, type Page } from '../lib/api';
import { useAuth } from '../lib/auth';
import { date, money, titleCase } from '../lib/format';
import { STATUS_TONE, options, useClientOptions, type ProjectSummary } from '../lib/types';
import { Badge, Button, EmptyState, ErrorState, PageHeader, Pagination, ProgressBar, SearchBox, Spinner } from '../components/ui';
import { FormModal, type FieldDef } from '../components/form';
import { toast } from '../components/toast';

const STATUSES = ['PLANNED', 'ACTIVE', 'ON_HOLD', 'COMPLETED'] as const;

export function projectFields(clients: { id: string; name: string }[]): FieldDef[] {
  return [
    { name: 'name', label: 'Project name', required: true, placeholder: 'e.g. 35 KLD ETP – Karad' },
    { name: 'clientId', label: 'Client', type: 'select', options: clients.map((c) => ({ value: c.id, label: c.name })), half: true },
    { name: 'location', label: 'Location', half: true },
    { name: 'startDate', label: 'Start date', type: 'date', required: true, half: true },
    { name: 'endDate', label: 'End date', type: 'date', half: true },
    { name: 'budget', label: 'Budget (₹)', type: 'number', half: true },
    { name: 'status', label: 'Status', type: 'select', required: true, options: options(STATUSES, titleCase), half: true },
    { name: 'description', label: 'Description', type: 'textarea' },
  ];
}

export default function Projects() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const clients = useClientOptions();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['projects', { search, status, page }],
    queryFn: () => api<Page<ProjectSummary>>('/projects', { query: { search, status, page } }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle="Plants being built, monitoring jobs and consultancy work"
        actions={
          <>
            <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => download('/projects/export.xlsx').catch(toast.error)}>Export Excel</Button>
            {can('projects:write') && <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>New project</Button>}
          </>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search name or location" />
        <select className="input w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
        </select>
      </div>

      {isLoading ? <Spinner /> : error ? <ErrorState error={error} retry={refetch} /> : !data?.items.length ? (
        <div className="card"><EmptyState title="No projects yet" hint="Create a project, or convert a won enquiry into one." /></div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="bg-slate-50">
                <tr><th className="table-th">Project</th><th className="table-th">Client</th><th className="table-th">Status</th><th className="table-th w-40">Progress</th><th className="table-th">Budget / spent</th><th className="table-th">Dates</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((p) => (
                  <tr key={p.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/projects/${p.id}`)}>
                    <td className="table-td"><Link to={`/projects/${p.id}`} className="font-medium text-slate-900 hover:underline">{p.name}</Link><p className="text-xs text-slate-500">{p.location}</p></td>
                    <td className="table-td">{p.client?.name ?? '—'}</td>
                    <td className="table-td"><Badge tone={STATUS_TONE[p.status]}>{titleCase(p.status)}</Badge></td>
                    <td className="table-td"><ProgressBar value={p.progress} /><p className="mt-1 text-xs text-slate-500">{p.progress}% · {p.tasksDone}/{p.taskCount} tasks</p></td>
                    <td className="table-td"><p>{money(p.budget)}</p><p className={`text-xs ${p.spent > p.budget ? 'text-red-600' : 'text-slate-500'}`}>spent {money(p.spent)}</p></td>
                    <td className="table-td text-xs text-slate-500">{date(p.startDate)}<br />{p.endDate ? `→ ${date(p.endDate)}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pages={data.pages} onPage={setPage} />
        </div>
      )}

      <FormModal
        title="New project"
        open={creating}
        onClose={() => setCreating(false)}
        fields={projectFields(clients)}
        initial={{ status: 'ACTIVE', startDate: new Date().toISOString().slice(0, 10), budget: 0 }}
        successMessage="Project created"
        onSubmit={async (v) => {
          const p = await api<{ id: string }>('/projects', { method: 'POST', body: v });
          navigate(`/projects/${p.id}`);
        }}
      />
    </>
  );
}
