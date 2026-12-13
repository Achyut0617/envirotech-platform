import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useFeatures } from '../lib/useModules';
import { Card, ErrorState, PageHeader, Spinner } from '../components/ui';
import { toast } from '../components/toast';

export default function Modules() {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useFeatures();

  async function toggle(key: string, enabled: boolean) {
    try {
      await api(`/features/${key}`, { method: 'PATCH', body: { enabled } });
      await qc.invalidateQueries({ queryKey: ['features'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(enabled ? 'Module switched on' : 'Module switched off');
    } catch (err) {
      toast.error(err);
    }
  }

  if (isLoading) return <Spinner />;
  if (error) return <ErrorState error={error} retry={refetch} />;

  return (
    <>
      <PageHeader title="Modules" subtitle="Switch parts of the app on or off for everyone. Data is never deleted: switching a module back on brings it all back." />
      <div className="grid gap-4 md:grid-cols-2">
        {data!.map((m) => (
          <Card key={m.key}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-semibold">{m.name}</p>
                <p className="mt-1 text-sm text-slate-500">{m.description}</p>
              </div>
              <button
                role="switch"
                aria-checked={m.enabled}
                aria-label={`${m.name} ${m.enabled ? 'on' : 'off'}`}
                onClick={() => toggle(m.key, !m.enabled)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition ${m.enabled ? 'bg-brand-600' : 'bg-slate-300'}`}
              >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${m.enabled ? 'left-[22px]' : 'left-0.5'}`} />
              </button>
            </div>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-sm text-slate-500">Changes reach every server within about 10 seconds.</p>
    </>
  );
}
