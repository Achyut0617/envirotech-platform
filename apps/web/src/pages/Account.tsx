import { useState } from 'react';
import { api, setSession } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button, Card, PageHeader } from '../components/ui';
import { FormModal } from '../components/form';

export default function Account() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PageHeader title="Account" />
      <Card title="Your details" className="max-w-lg">
        <dl className="grid grid-cols-3 gap-y-2 text-sm">
          <dt className="text-slate-500">Name</dt><dd className="col-span-2">{user?.name}</dd>
          <dt className="text-slate-500">Email</dt><dd className="col-span-2">{user?.email}</dd>
          <dt className="text-slate-500">Role</dt><dd className="col-span-2 capitalize">{user?.role.toLowerCase()}</dd>
        </dl>
        <Button className="mt-4" variant="secondary" onClick={() => setOpen(true)}>Change password</Button>
      </Card>
      <FormModal
        title="Change password"
        open={open}
        onClose={() => setOpen(false)}
        successMessage="Password changed. Other devices were signed out."
        fields={[
          { name: 'currentPassword', label: 'Current password', type: 'password', required: true },
          { name: 'newPassword', label: 'New password', type: 'password', required: true, hint: 'At least 8 characters' },
        ]}
        onSubmit={async (v) => setSession(await api('/auth/change-password', { method: 'POST', body: v }))}
      />
    </>
  );
}
