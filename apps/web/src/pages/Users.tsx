import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dateTime, titleCase } from '../lib/format';
import { options, useClientOptions } from '../lib/types';
import { Badge, Button, ErrorState, PageHeader, Spinner } from '../components/ui';
import { FormModal, useFormState } from '../components/form';

interface UserRow {
  id: string; email: string; name: string; role: string; active: boolean; clientId: string | null;
  client: { id: string; name: string } | null; lastLoginAt: string | null;
}

const ROLES = ['ADMIN', 'MANAGER', 'STAFF', 'CLIENT'] as const;
const ROLE_HELP: Record<string, string> = {
  ADMIN: 'Everything, including users and module switches',
  MANAGER: 'All projects, clients, compliance, plants and enquiries',
  STAFF: 'Field work: tick tasks, add readings, upload files',
  CLIENT: 'Read-only view of their own company',
};

export default function Users() {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const clients = useClientOptions();
  const form = useFormState<UserRow>();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['users'], queryFn: () => api<UserRow[]>('/users') });

  if (isLoading) return <Spinner />;
  if (error) return <ErrorState error={error} retry={refetch} />;

  return (
    <>
      <PageHeader title="Users" subtitle="Who can sign in, and what each person can do" actions={<Button icon={<Plus className="h-4 w-4" />} onClick={form.create}>Add user</Button>} />
      <div className="mb-4 grid gap-2 text-xs text-slate-500 sm:grid-cols-2 lg:grid-cols-4">
        {ROLES.map((r) => <div key={r} className="card p-3"><Badge tone="blue">{titleCase(r)}</Badge><p className="mt-1">{ROLE_HELP[r]}</p></div>)}
      </div>
      <div className="card overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100">
          <thead className="bg-slate-50"><tr><th className="table-th">Name</th><th className="table-th">Role</th><th className="table-th">Status</th><th className="table-th">Last sign-in</th><th className="table-th" /></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data!.map((u) => (
              <tr key={u.id}>
                <td className="table-td"><p className="font-medium">{u.name}{u.id === me?.id && <span className="text-xs text-slate-400"> (you)</span>}</p><p className="text-xs text-slate-500">{u.email}</p></td>
                <td className="table-td"><Badge tone="blue">{titleCase(u.role)}</Badge>{u.client && <p className="mt-1 text-xs text-slate-500">{u.client.name}</p>}</td>
                <td className="table-td"><Badge tone={u.active ? 'green' : 'gray'}>{u.active ? 'Active' : 'Disabled'}</Badge></td>
                <td className="table-td text-sm text-slate-500">{dateTime(u.lastLoginAt)}</td>
                <td className="table-td text-right"><button className="rounded p-1.5 text-slate-400 hover:bg-slate-100" onClick={() => form.edit(u)} aria-label="Edit"><Pencil className="h-4 w-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <FormModal
        title={form.record ? 'Edit user' : 'Add user'}
        open={form.open}
        onClose={form.close}
        fields={[
          { name: 'name', label: 'Name', required: true, half: true },
          { name: 'email', label: 'Email', type: 'email', required: true, half: true },
          { name: 'role', label: 'Role', type: 'select', required: true, options: options(ROLES, titleCase), half: true },
          { name: 'clientId', label: 'Client (for client users)', type: 'select', options: clients.map((c) => ({ value: c.id, label: c.name })), half: true },
          { name: 'password', label: form.record ? 'New password (leave blank to keep)' : 'Password', type: 'password', required: !form.record, hint: 'At least 8 characters' },
          { name: 'active', label: 'Account active', type: 'checkbox' },
        ]}
        initial={form.record ? { ...form.record, clientId: form.record.clientId ?? '' } : { role: 'STAFF', active: true }}
        onSubmit={async (v) => {
          const body = { ...v, clientId: v.clientId || null, ...(v.password ? {} : { password: undefined }) };
          if (form.record) await api(`/users/${form.record.id}`, { method: 'PATCH', body });
          else await api('/users', { method: 'POST', body });
          qc.invalidateQueries({ queryKey: ['users'] });
          qc.invalidateQueries({ queryKey: ['user-options'] });
        }}
      />
    </>
  );
}
