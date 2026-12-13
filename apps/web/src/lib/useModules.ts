import { useQuery } from '@tanstack/react-query';
import { APP_MODULES } from '../modules';
import { api } from './api';
import { useAuth } from './auth';

export interface FeatureInfo { key: string; name: string; description: string; enabled: boolean }

export const useFeatures = () =>
  useQuery({ queryKey: ['features'], queryFn: () => api<FeatureInfo[]>('/features'), staleTime: 60_000, enabled: !!useAuth().user });

/** Modules the current user should see: switched on, and allowed for their role. */
export function useVisibleModules() {
  const { can } = useAuth();
  const { data: features } = useFeatures();
  const enabled = new Set(features?.filter((f) => f.enabled).map((f) => f.key));
  return APP_MODULES.filter((m) => (!m.feature || (features ? enabled.has(m.feature) : false)) && (!m.permission || can(m.permission)));
}

export function useFeatureOn(key: string) {
  const { data } = useFeatures();
  return !!data?.find((f) => f.key === key)?.enabled;
}
