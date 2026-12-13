import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { date, money, titleCase } from '../lib/format';
import { STATUS_TONE, PARAM_LABELS, type DueState, type Param } from '../lib/types';
import { Badge, Card, ErrorState, PageHeader, ProgressBar, Spinner, Stat } from '../components/ui';

interface DashboardData {
  projects?: { active: number; budget: number; spent: number; openTasks: number; overdue: { id: string; name: string; endDate: string }[] };
  myTasks?: { id: string; title: string; dueDate: string | null; project: { id: string; name: string } }[];
  compliance?: { overdue: number; dueSoon: number; next: { id: string; title: string; client: string; dueDate: string; state: DueState }[] };
  om?: { plants: number; missingToday: { id: string; name: string }[]; outOfLimit: { id: string; name: string; flags: Param[] }[] };
  enquiries?: { byStatus: { status: string; count: number; value: number }[]; followUps: { id: string; title: string; followUpDate: string; status: string }[] };
}

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function Dashboard() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['dashboard'], queryFn: () => api<DashboardData>('/dashboard'), refetchInterval: 120_000 });

  if (isLoading) return <Spinner />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const d = data!;
  const pipeline = d.enquiries?.byStatus.filter((s) => s.status === 'NEW' || s.status === 'QUOTED') ?? [];

  return (
    <>
      <PageHeader title={`${greeting()}, ${user?.name.split(' ')[0]}`} subtitle="What needs attention today" />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {d.projects && <Stat label="Active projects" value={d.projects.active} hint={`${d.projects.openTasks} open tasks`} />}
        {d.compliance && (
          <Stat label="Compliance overdue" value={d.compliance.overdue} tone={d.compliance.overdue ? 'red' : undefined} hint={`${d.compliance.dueSoon} due soon`} />
        )}
        {d.om && (
          <Stat label="Plants out of limit" value={d.om.outOfLimit.length} tone={d.om.outOfLimit.length ? 'red' : undefined} hint={`${d.om.missingToday.length} without today's reading`} />
        )}
        {d.enquiries && (
          <Stat label="Open enquiries" value={pipeline.reduce((s, p) => s + p.count, 0)} hint={`${money(pipeline.reduce((s, p) => s + p.value, 0))} quoted`} />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {d.compliance && (
          <Card title="Compliance due" action={<Link className="text-sm text-brand-700 hover:underline" to="/compliance">View all</Link>}>
            {d.compliance.next.length === 0 ? <p className="text-sm text-slate-500">Nothing due in the reminder window. 🎉</p> : (
              <ul className="divide-y divide-slate-100">
                {d.compliance.next.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0"><p className="truncate text-sm font-medium">{c.title}</p><p className="text-xs text-slate-500">{c.client} · {date(c.dueDate)}</p></div>
                    <Badge tone={STATUS_TONE[c.state]}>{titleCase(c.state)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {d.om && (
          <Card title="Plant O&M" action={<Link className="text-sm text-brand-700 hover:underline" to="/plants">All plants</Link>}>
            {d.om.outOfLimit.length === 0 && d.om.missingToday.length === 0 && <p className="text-sm text-slate-500">All {d.om.plants} plants reported and within limits.</p>}
            {d.om.outOfLimit.map((p) => (
              <Link key={p.id} to={`/plants/${p.id}`} className="mb-2 flex items-center justify-between rounded-lg bg-red-50 px-3 py-2 text-sm hover:bg-red-100">
                <span className="font-medium text-red-800">{p.name}</span>
                <span className="text-xs text-red-700">{p.flags.map((f) => PARAM_LABELS[f]).join(', ')}</span>
              </Link>
            ))}
            {d.om.missingToday.map((p) => (
              <Link key={p.id} to={`/plants/${p.id}`} className="mb-2 flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-sm hover:bg-amber-100">
                <span className="font-medium text-amber-900">{p.name}</span><span className="text-xs text-amber-800">No reading today</span>
              </Link>
            ))}
          </Card>
        )}

        {d.projects && (
          <Card title="Budget (open projects)">
            <div className="mb-2 flex justify-between text-sm"><span>Spent {money(d.projects.spent)}</span><span className="text-slate-500">of {money(d.projects.budget)}</span></div>
            <ProgressBar value={d.projects.budget ? (d.projects.spent / d.projects.budget) * 100 : 0} tone={d.projects.spent > d.projects.budget ? 'red' : 'green'} />
            {d.projects.overdue.length > 0 && (
              <div className="mt-4">
                <p className="mb-1 text-sm font-medium text-red-700">Past end date</p>
                {d.projects.overdue.map((p) => <Link key={p.id} to={`/projects/${p.id}`} className="block text-sm hover:underline">{p.name} · {date(p.endDate)}</Link>)}
              </div>
            )}
          </Card>
        )}

        {d.myTasks && (
          <Card title="My tasks">
            {d.myTasks.length === 0 ? <p className="text-sm text-slate-500">No open tasks assigned to you.</p> : (
              <ul className="divide-y divide-slate-100">
                {d.myTasks.map((t) => (
                  <li key={t.id} className="py-2">
                    <Link to={`/projects/${t.project.id}`} className="text-sm font-medium hover:underline">{t.title}</Link>
                    <p className="text-xs text-slate-500">{t.project.name}{t.dueDate && ` · due ${date(t.dueDate)}`}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {d.enquiries && d.enquiries.followUps.length > 0 && (
          <Card title="Enquiry follow-ups (next 3 days)" action={<Link className="text-sm text-brand-700 hover:underline" to="/enquiries">Enquiries</Link>}>
            <ul className="divide-y divide-slate-100">
              {d.enquiries.followUps.map((e) => (
                <li key={e.id} className="flex items-center justify-between py-2 text-sm">
                  <span>{e.title}</span><span className="text-xs text-slate-500">{date(e.followUpDate)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
