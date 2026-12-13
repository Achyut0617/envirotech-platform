import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, type Page } from '../lib/api';
import { dateTime } from '../lib/format';
import { Badge, ErrorState, PageHeader, Pagination, Spinner } from '../components/ui';

interface AuditRow { id: string; method: string; path: string; statusCode: number; ip: string | null; createdAt: string; user: { name: string; email: string } | null }

const METHOD_TONE = { POST: 'green', PATCH: 'blue', PUT: 'blue', DELETE: 'red' } as const;

export default function Audit() {
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['audit', page],
    queryFn: () => api<Page<AuditRow>>('/audit', { query: { page, pageSize: 50 } }),
    placeholderData: keepPreviousData,
  });
  if (isLoading) return <Spinner />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  return (
    <>
      <PageHeader title="Audit log" subtitle="Every change made in the app: who, what and when" />
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className="bg-slate-50"><tr><th className="table-th">When</th><th className="table-th">Who</th><th className="table-th">Action</th><th className="table-th">IP</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data!.items.map((a) => (
                <tr key={a.id}>
                  <td className="table-td whitespace-nowrap text-xs">{dateTime(a.createdAt)}</td>
                  <td className="table-td">{a.user?.name ?? '—'}</td>
                  <td className="table-td"><Badge tone={METHOD_TONE[a.method as keyof typeof METHOD_TONE] ?? 'gray'}>{a.method}</Badge> <code className="text-xs text-slate-600">{a.path}</code></td>
                  <td className="table-td text-xs text-slate-500">{a.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={data!.page} pages={data!.pages} onPage={setPage} />
      </div>
    </>
  );
}
