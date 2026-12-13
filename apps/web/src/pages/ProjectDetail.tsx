import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calendar, CheckCircle2, Circle, MapPin, Pencil, Plus, Trash2, User } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { date, money, titleCase, toInputDate } from '../lib/format';
import { STATUS_TONE, options, useClientOptions, useUserOptions, type ProjectDetail as Project, type Task } from '../lib/types';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, ProgressBar, Spinner, Stat } from '../components/ui';
import { FormModal, useFormState, type FieldDef } from '../components/form';
import { Files } from '../components/Files';
import { confirmAction, toast } from '../components/toast';
import { projectFields } from './Projects';

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { can } = useAuth();
  const clients = useClientOptions();
  const users = useUserOptions();
  const [editing, setEditing] = useState(false);
  const taskForm = useFormState<Task>();
  const [addingExpense, setAddingExpense] = useState(false);

  const key = ['project', id];
  const { data: p, isLoading, error, refetch } = useQuery({ queryKey: key, queryFn: () => api<Project>(`/projects/${id}`) });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ['projects'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };

  if (isLoading) return <Spinner />;
  if (error || !p) return <ErrorState error={error} retry={refetch} />;

  const remaining = p.budget - p.spent;
  const write = can('projects:write');

  const taskFields: FieldDef[] = [
    { name: 'title', label: 'Task', required: true },
    { name: 'type', label: 'Type', type: 'select', required: true, options: [{ value: 'PAPER', label: 'Paper work' }, { value: 'ONSITE', label: 'On-site' }], half: true },
    { name: 'assigneeId', label: 'Assigned to', type: 'select', options: users.map((u) => ({ value: u.id, label: u.name })), half: true },
    { name: 'dueDate', label: 'Due date', type: 'date', half: true },
    { name: 'note', label: 'Note', type: 'textarea' },
  ];

  return (
    <>
      <Link to="/projects" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Projects</Link>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{p.name} <Badge tone={STATUS_TONE[p.status]}>{titleCase(p.status)}</Badge></span>}
        subtitle={
          <span className="flex flex-wrap gap-4">
            {p.client && <span>{p.client.name}</span>}
            {p.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{p.location}</span>}
            <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{date(p.startDate)}{p.endDate && ` → ${date(p.endDate)}`}</span>
          </span>
        }
        actions={write && (
          <>
            <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(true)}>Edit</Button>
            <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={async () => {
              if (await confirmAction(`Delete "${p.name}" with all its tasks, expenses and files? This cannot be undone.`, () => api(`/projects/${p.id}`, { method: 'DELETE' }), 'Project deleted')) {
                qc.invalidateQueries({ queryKey: ['projects'] });
                navigate('/projects');
              }
            }}>Delete</Button>
          </>
        )}
      />
      {p.description && <p className="-mt-3 mb-6 max-w-3xl text-sm text-slate-600">{p.description}</p>}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Progress" value={`${p.progress}%`} hint={<ProgressBar value={p.progress} />} />
        <Stat label="Budget" value={money(p.budget)} />
        <Stat label="Spent" value={money(p.spent)} tone={p.spent > p.budget ? 'red' : undefined} />
        <Stat label="Remaining" value={money(remaining)} tone={remaining < 0 ? 'red' : remaining < p.budget * 0.1 ? 'yellow' : undefined} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Card title={`Tasks (${p.tasks.filter((t) => t.completed).length}/${p.tasks.length})`} action={write && <Button icon={<Plus className="h-4 w-4" />} onClick={taskForm.create}>Add task</Button>}>
            {p.tasks.length === 0 ? <EmptyState title="No tasks yet" hint="Break the project into paper work and on-site tasks." /> : (
              <ul className="space-y-3">{p.tasks.map((t) => <TaskRow key={t.id} task={t} onChange={refresh} onEdit={() => taskForm.edit(t)} />)}</ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Expenses" action={can('expenses:write') && <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setAddingExpense(true)}>Add</Button>}>
            {p.expenses.length === 0 ? <p className="text-sm text-slate-500">No expenses recorded.</p> : (
              <ul className="divide-y divide-slate-100">
                {p.expenses.map((e) => (
                  <li key={e.id} className="flex items-start justify-between gap-2 py-2 text-sm">
                    <div className="min-w-0"><p className="font-medium">{e.description}</p><p className="text-xs text-slate-500">{date(e.date)}{e.task && ` · ${e.task.title}`}</p></div>
                    <div className="flex items-center gap-1">
                      <span className="whitespace-nowrap font-medium">{money(e.amount)}</span>
                      {can('expenses:write') && (
                        <button className="rounded p-1 text-slate-400 hover:text-red-600" aria-label="Delete expense"
                          onClick={async () => (await confirmAction('Delete this expense?', () => api(`/projects/expenses/${e.id}`, { method: 'DELETE' }), 'Expense deleted')) && refresh()}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Project files"><Files files={p.files} target={{ projectId: p.id }} onChange={refresh} /></Card>
        </div>
      </div>

      <FormModal
        title="Edit project"
        open={editing}
        onClose={() => setEditing(false)}
        fields={projectFields(clients)}
        initial={{ ...p, clientId: p.clientId ?? '', startDate: toInputDate(p.startDate), endDate: toInputDate(p.endDate) }}
        onSubmit={async (v) => { await api(`/projects/${p.id}`, { method: 'PATCH', body: v }); refresh(); }}
      />
      <FormModal
        title={taskForm.record ? 'Edit task' : 'Add task'}
        open={taskForm.open}
        onClose={taskForm.close}
        fields={taskFields}
        initial={taskForm.record ? { ...taskForm.record, assigneeId: taskForm.record.assigneeId ?? '', dueDate: toInputDate(taskForm.record.dueDate) } : { type: 'ONSITE' }}
        onSubmit={async (v) => {
          if (taskForm.record) await api(`/projects/tasks/${taskForm.record.id}`, { method: 'PATCH', body: v });
          else await api(`/projects/${p.id}/tasks`, { method: 'POST', body: v });
          refresh();
        }}
      />
      <FormModal
        title="Add expense"
        open={addingExpense}
        onClose={() => setAddingExpense(false)}
        fields={[
          { name: 'description', label: 'Description', required: true, placeholder: 'e.g. Blower purchase' },
          { name: 'amount', label: 'Amount (₹)', type: 'number', required: true, half: true },
          { name: 'date', label: 'Date', type: 'date', required: true, half: true },
          { name: 'taskId', label: 'For task', type: 'select', options: options(p.tasks.map((t) => t.id), (tid) => p.tasks.find((t) => t.id === tid)!.title) },
        ]}
        initial={{ date: new Date().toISOString().slice(0, 10) }}
        successMessage="Expense added"
        onSubmit={async (v) => { await api(`/projects/${p.id}/expenses`, { method: 'POST', body: v }); refresh(); }}
      />
    </>
  );
}

function TaskRow({ task: t, onChange, onEdit }: { task: Task; onChange: () => void; onEdit: () => void }) {
  const { can } = useAuth();
  const [newItem, setNewItem] = useState('');
  const canTick = can('tasks:update');
  const write = can('projects:write');
  const run = (p: Promise<unknown>) => p.then(onChange).catch(toast.error);

  const addItem = (e: FormEvent) => {
    e.preventDefault();
    if (!newItem.trim()) return;
    run(api(`/projects/tasks/${t.id}/subtasks`, { method: 'POST', body: { title: newItem } }));
    setNewItem('');
  };

  const overdue = !t.completed && t.dueDate && new Date(t.dueDate) < new Date();

  return (
    <li className={`rounded-lg border p-3 ${t.completed ? 'border-slate-100 bg-slate-50' : 'border-slate-200'}`}>
      <div className="flex items-start gap-3">
        <button disabled={!canTick} onClick={() => run(api(`/projects/tasks/${t.id}`, { method: 'PATCH', body: { completed: !t.completed } }))}
          className="mt-0.5 text-slate-400 hover:text-brand-600 disabled:cursor-default" aria-label={t.completed ? 'Mark not done' : 'Mark done'}>
          {t.completed ? <CheckCircle2 className="h-5 w-5 text-brand-600" /> : <Circle className="h-5 w-5" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`font-medium ${t.completed ? 'text-slate-400 line-through' : ''}`}>{t.title}</p>
            <Badge tone={t.type === 'ONSITE' ? 'blue' : 'gray'}>{t.type === 'ONSITE' ? 'On-site' : 'Paper'}</Badge>
          </div>
          <p className="mt-0.5 flex flex-wrap gap-3 text-xs text-slate-500">
            {t.assignee && <span className="inline-flex items-center gap-1"><User className="h-3 w-3" />{t.assignee.name}</span>}
            {t.dueDate && <span className={overdue ? 'font-medium text-red-600' : ''}>Due {date(t.dueDate)}</span>}
          </p>
          {t.note && <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{t.note}</p>}

          {(t.subtasks.length > 0 || canTick) && (
            <ul className="mt-2 space-y-1">
              {t.subtasks.map((s) => (
                <li key={s.id} className="group flex items-center gap-2 text-sm">
                  <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-600" checked={s.completed} disabled={!canTick}
                    onChange={() => run(api(`/projects/subtasks/${s.id}`, { method: 'PATCH', body: { completed: !s.completed } }))} />
                  <span className={s.completed ? 'text-slate-400 line-through' : ''}>{s.title}</span>
                  {canTick && (
                    <button className="invisible text-slate-300 hover:text-red-600 group-hover:visible" aria-label="Remove item"
                      onClick={() => run(api(`/projects/subtasks/${s.id}`, { method: 'DELETE' }))}><Trash2 className="h-3.5 w-3.5" /></button>
                  )}
                </li>
              ))}
              {canTick && (
                <li>
                  <form onSubmit={addItem}>
                    <input className="w-full border-0 border-b border-dashed border-slate-200 bg-transparent px-0 py-1 text-sm outline-none focus:border-brand-500" placeholder="+ Add checklist item" value={newItem} onChange={(e) => setNewItem(e.target.value)} />
                  </form>
                </li>
              )}
            </ul>
          )}
          <div className="mt-2"><Files files={t.files} target={{ taskId: t.id }} onChange={onChange} compact /></div>
        </div>
        {write && (
          <div className="flex gap-1">
            <button className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={onEdit} aria-label="Edit task"><Pencil className="h-4 w-4" /></button>
            <button className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Delete task"
              onClick={async () => (await confirmAction(`Delete task "${t.title}"?`, () => api(`/projects/tasks/${t.id}`, { method: 'DELETE' }), 'Task deleted')) && onChange()}>
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
