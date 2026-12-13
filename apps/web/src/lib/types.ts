import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { useAuth } from './auth';
import type { Tone } from '../components/ui';

export interface Ref { id: string; name: string }

export interface FileObject { id: string; name: string; size: number; mimeType: string; createdAt: string }

export interface Client {
  id: string; name: string; contactPerson: string | null; phone: string | null; email: string | null;
  address: string | null; industry: string | null; notes: string | null;
  _count?: { projects: number; plants: number; compliance: number };
}

export type ProjectStatus = 'PLANNED' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED';
export interface ProjectSummary {
  id: string; name: string; description: string | null; location: string | null; status: ProjectStatus;
  startDate: string; endDate: string | null; budget: number; client: Ref | null; clientId: string | null;
  progress: number; spent: number; taskCount: number; tasksDone: number;
}
export interface Subtask { id: string; title: string; completed: boolean }
export interface Task {
  id: string; title: string; type: 'PAPER' | 'ONSITE'; note: string | null; dueDate: string | null; completed: boolean;
  assigneeId: string | null; assignee: Ref | null; subtasks: Subtask[]; files: FileObject[];
}
export interface Expense { id: string; date: string; description: string; amount: number; task: { id: string; title: string } | null }
export interface ProjectDetail extends ProjectSummary { tasks: Task[]; expenses: Expense[]; files: FileObject[] }

export type DueState = 'DONE' | 'OVERDUE' | 'DUE_SOON' | 'UPCOMING';
export interface ComplianceItem {
  id: string; clientId: string; client: Ref; type: string; title: string; authority: string | null; referenceNo: string | null;
  dueDate: string; remindDaysBefore: number; status: 'PENDING' | 'SUBMITTED' | 'DONE'; notes: string | null; state: DueState;
}

export type Param = 'flowKld' | 'ph' | 'cod' | 'bod' | 'tss' | 'mlss' | 'dissolvedO2' | 'sludgeKg';
export interface Flag { param: Param; value: number; limit: { min?: number; max?: number } }
export interface Reading {
  id: string; takenAt: string; flowKld: number | null; ph: number | null; cod: number | null; bod: number | null; tss: number | null;
  mlss: number | null; dissolvedO2: number | null; sludgeKg: number | null; chemicals: string | null; remarks: string | null;
  recordedBy: { name: string } | null; flags: Flag[];
}
export type Limits = Partial<Record<Param, { min?: number; max?: number }>>;
export interface Plant {
  id: string; name: string; type: string; capacityKld: number | null; location: string | null; clientId: string | null; client: Ref | null;
  limits: Limits | null; active: boolean; lastReading?: Reading | null; lastFlags?: Flag[]; defaultLimits?: Limits; files?: FileObject[];
}

export interface Enquiry {
  id: string; title: string; clientId: string | null; client: Ref | null; contactName: string | null; contactPhone: string | null;
  source: string; service: string | null; capacityKld: number | null; status: 'NEW' | 'QUOTED' | 'WON' | 'LOST';
  quoteAmount: number | null; followUpDate: string | null; notes: string | null; projectId: string | null; createdAt: string;
}

export const PARAM_LABELS: Record<Param, string> = {
  flowKld: 'Flow (KLD)', ph: 'pH', cod: 'COD (mg/L)', bod: 'BOD (mg/L)', tss: 'TSS (mg/L)', mlss: 'MLSS (mg/L)', dissolvedO2: 'DO (mg/L)', sludgeKg: 'Sludge (kg)',
};

export const STATUS_TONE: Record<string, Tone> = {
  ACTIVE: 'green', PLANNED: 'blue', ON_HOLD: 'yellow', COMPLETED: 'gray',
  NEW: 'blue', QUOTED: 'yellow', WON: 'green', LOST: 'gray',
  OVERDUE: 'red', DUE_SOON: 'yellow', UPCOMING: 'blue', DONE: 'green',
};

export const options = (values: readonly string[], label: (v: string) => string) => values.map((v) => ({ value: v, label: label(v) }));

/** Dropdown data shared by many forms. Only fetched for roles that can read it. */
export function useClientOptions() {
  const { can } = useAuth();
  return useQuery({ queryKey: ['client-options'], queryFn: () => api<Ref[]>('/clients/options'), enabled: can('clients:read'), staleTime: 60_000 }).data ?? [];
}

export function useUserOptions() {
  const { user } = useAuth();
  return useQuery({ queryKey: ['user-options'], queryFn: () => api<Ref[]>('/users/options'), enabled: !!user && user.role !== 'CLIENT', staleTime: 60_000 }).data ?? [];
}
