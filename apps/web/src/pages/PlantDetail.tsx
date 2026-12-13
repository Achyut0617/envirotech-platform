import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, Pencil, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { api, type Page } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dateTime } from '../lib/format';
import { PARAM_LABELS, useClientOptions, type Limits, type Param, type Plant, type Reading } from '../lib/types';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Pagination, Spinner } from '../components/ui';
import { FormModal, type FieldDef } from '../components/form';
import { Files } from '../components/Files';
import { confirmAction } from '../components/toast';
import { plantFields } from './Plants';

const PARAMS = Object.keys(PARAM_LABELS) as Param[];
const LIMIT_PARAMS: Param[] = ['ph', 'bod', 'cod', 'tss', 'dissolvedO2', 'mlss'];

export default function PlantDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { can } = useAuth();
  const clients = useClientOptions();
  const [page, setPage] = useState(1);
  const [days, setDays] = useState(30);
  const [chartParam, setChartParam] = useState<Param>('bod');
  const [modal, setModal] = useState<'reading' | 'edit' | 'limits' | null>(null);

  const plantQ = useQuery({ queryKey: ['plant', id], queryFn: () => api<Plant>(`/om/plants/${id}`) });
  const readingsQ = useQuery({ queryKey: ['readings', id, page], queryFn: () => api<Page<Reading>>(`/om/plants/${id}/readings`, { query: { page, pageSize: 20 } }) });
  const chartQ = useQuery({ queryKey: ['readings-chart', id, days], queryFn: () => api<Page<Reading>>(`/om/plants/${id}/readings`, { query: { days, pageSize: 366 } }) });

  const refresh = () => {
    for (const k of [['plant', id], ['readings', id], ['readings-chart', id], ['plants'], ['dashboard']]) qc.invalidateQueries({ queryKey: k });
  };

  if (plantQ.isLoading) return <Spinner />;
  if (plantQ.error || !plantQ.data) return <ErrorState error={plantQ.error} retry={plantQ.refetch} />;
  const p = plantQ.data;
  const limits: Limits = { ...(p.defaultLimits ?? {}), ...(p.limits ?? {}) };
  const chartData = [...(chartQ.data?.items ?? [])].reverse().map((r) => ({ t: new Date(r.takenAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }), v: r[chartParam] }));

  const readingFields: FieldDef[] = [
    { name: 'takenAt', label: 'Date & time', type: 'datetime-local', required: true },
    ...PARAMS.map((param) => ({
      name: param, label: PARAM_LABELS[param], type: 'number' as const, half: true,
      hint: limits[param] ? `Limit ${limits[param]!.min ?? ''}${limits[param]!.min != null && limits[param]!.max != null ? '–' : ''}${limits[param]!.max ?? ''}` : undefined,
    })),
    { name: 'chemicals', label: 'Chemicals used', placeholder: 'e.g. Alum 10 kg, Polymer 1 kg' },
    { name: 'remarks', label: 'Remarks', type: 'textarea' },
  ];

  const limitFields: FieldDef[] = LIMIT_PARAMS.flatMap((param) => [
    { name: `${param}.min`, label: `${PARAM_LABELS[param]} min`, type: 'number' as const, half: true },
    { name: `${param}.max`, label: `${PARAM_LABELS[param]} max`, type: 'number' as const, half: true },
  ]);
  const limitInitial = Object.fromEntries(LIMIT_PARAMS.flatMap((param) => [[`${param}.min`, limits[param]?.min ?? ''], [`${param}.max`, limits[param]?.max ?? '']]));

  const nowLocal = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  };

  return (
    <>
      <Link to="/plants" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Plants</Link>
      <PageHeader
        title={<span className="flex items-center gap-3">{p.name} <Badge tone="blue">{p.type}{p.capacityKld ? ` · ${p.capacityKld} KLD` : ''}</Badge></span>}
        subtitle={[p.client?.name, p.location].filter(Boolean).join(' · ')}
        actions={
          <>
            {can('readings:write') && <Button icon={<Plus className="h-4 w-4" />} onClick={() => setModal('reading')}>Add reading</Button>}
            {can('plants:write') && (
              <>
                <Button variant="secondary" icon={<SlidersHorizontal className="h-4 w-4" />} onClick={() => setModal('limits')}>Limits</Button>
                <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setModal('edit')}>Edit</Button>
                <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={async () => {
                  if (await confirmAction(`Delete "${p.name}" and all its readings?`, () => api(`/om/plants/${p.id}`, { method: 'DELETE' }), 'Plant deleted')) navigate('/plants');
                }}>Delete</Button>
              </>
            )}
          </>
        }
      />

      <Card
        className="mb-6"
        title="Trend"
        action={
          <div className="flex gap-2">
            <select className="input w-auto py-1" value={chartParam} onChange={(e) => setChartParam(e.target.value as Param)}>
              {PARAMS.map((param) => <option key={param} value={param}>{PARAM_LABELS[param]}</option>)}
            </select>
            <select className="input w-auto py-1" value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option><option value={365}>1 year</option>
            </select>
          </div>
        }
      >
        {chartQ.isLoading ? <Spinner /> : chartData.length === 0 ? <EmptyState title="No readings in this period" /> : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="t" fontSize={12} tickMargin={6} />
                <YAxis fontSize={12} width={45} />
                <Tooltip formatter={(v) => [v as number, PARAM_LABELS[chartParam]]} />
                {limits[chartParam]?.max != null && <ReferenceLine y={limits[chartParam]!.max} ifOverflow="extendDomain" stroke="#dc2626" strokeDasharray="4 4" label={{ value: 'max', fontSize: 11, fill: '#dc2626' }} />}
                {limits[chartParam]?.min != null && <ReferenceLine y={limits[chartParam]!.min} ifOverflow="extendDomain" stroke="#d97706" strokeDasharray="4 4" label={{ value: 'min', fontSize: 11, fill: '#d97706' }} />}
                <Line type="monotone" dataKey="v" stroke="#047857" strokeWidth={2} dot={{ r: 3 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Logbook" className="overflow-hidden xl:col-span-2">
          {readingsQ.isLoading ? <Spinner /> : !readingsQ.data?.items.length ? <EmptyState title="No readings yet" hint="Add today's readings to start the logbook." /> : (
            <div className="-m-4">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-sm">
                  <thead className="bg-slate-50"><tr><th className="table-th">When</th>{PARAMS.map((param) => <th key={param} className="table-th whitespace-nowrap">{PARAM_LABELS[param].split(' ')[0]}</th>)}<th className="table-th">By</th>{can('plants:write') && <th />}</tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {readingsQ.data.items.map((r) => {
                      const bad = new Set(r.flags.map((f) => f.param));
                      return (
                        <tr key={r.id} title={[r.chemicals, r.remarks].filter(Boolean).join(' · ')}>
                          <td className="table-td whitespace-nowrap text-xs">{dateTime(r.takenAt)}</td>
                          {PARAMS.map((param) => <td key={param} className={`table-td ${bad.has(param) ? 'bg-red-50 font-semibold text-red-700' : ''}`}>{r[param] ?? '—'}</td>)}
                          <td className="table-td whitespace-nowrap text-xs text-slate-500">{r.recordedBy?.name ?? '—'}</td>
                          {can('plants:write') && (
                            <td className="table-td"><button className="text-slate-300 hover:text-red-600" aria-label="Delete reading"
                              onClick={async () => (await confirmAction('Delete this reading?', () => api(`/om/readings/${r.id}`, { method: 'DELETE' }), 'Reading deleted')) && refresh()}><Trash2 className="h-4 w-4" /></button></td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination page={readingsQ.data.page} pages={readingsQ.data.pages} onPage={setPage} />
            </div>
          )}
        </Card>
        <div className="space-y-6">
          <Card title="Discharge limits">
            <ul className="space-y-1 text-sm">
              {LIMIT_PARAMS.filter((param) => limits[param]).map((param) => (
                <li key={param} className="flex justify-between"><span className="text-slate-500">{PARAM_LABELS[param]}</span>
                  <span>{limits[param]!.min != null && `≥ ${limits[param]!.min} `}{limits[param]!.max != null && `≤ ${limits[param]!.max}`}</span></li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-400">Defaults follow general discharge standards. Set this plant's limits from its consent order.</p>
          </Card>
          <Card title="Plant documents"><Files files={p.files ?? []} target={{ plantId: p.id }} onChange={refresh} /></Card>
        </div>
      </div>

      <FormModal title="Add reading" open={modal === 'reading'} onClose={() => setModal(null)} fields={readingFields} initial={{ takenAt: nowLocal() }} successMessage="Reading saved"
        onSubmit={async (v) => {
          const r = await api<Reading>(`/om/plants/${p.id}/readings`, { method: 'POST', body: v });
          refresh();
          if (r.flags.length) setTimeout(() => alert(`Out of limit: ${r.flags.map((f) => `${PARAM_LABELS[f.param]} = ${f.value}`).join(', ')}`), 100);
        }} />
      <FormModal title="Edit plant" open={modal === 'edit'} onClose={() => setModal(null)} fields={[...plantFields(clients), { name: 'active', label: 'Active (show on dashboard)', type: 'checkbox' }]}
        initial={{ ...p, clientId: p.clientId ?? '' }}
        onSubmit={async (v) => { await api(`/om/plants/${p.id}`, { method: 'PATCH', body: v }); refresh(); }} />
      <FormModal title="Discharge limits" open={modal === 'limits'} onClose={() => setModal(null)} fields={limitFields} initial={limitInitial} successMessage="Limits saved"
        onSubmit={async (v) => {
          const out: Limits = {};
          for (const param of LIMIT_PARAMS) {
            const min = v[`${param}.min`] as number | null;
            const max = v[`${param}.max`] as number | null;
            if (min != null || max != null) out[param] = { ...(min != null ? { min } : {}), ...(max != null ? { max } : {}) };
          }
          await api(`/om/plants/${p.id}`, { method: 'PATCH', body: { limits: out } });
          refresh();
        }} />
    </>
  );
}
