// The list of switchable modules. Admins turn these on/off from Settings → Modules.
//
// To ADD a module:    1) add an entry here   2) mount its router in modules/index.ts
//                     3) add its page in apps/web/src/modules.tsx
// To REMOVE a module: switch it off in the UI (no deploy), or delete those three lines.

export interface ModuleInfo {
  key: string;
  name: string;
  description: string;
  defaultEnabled: boolean;
}

export const MODULES: readonly ModuleInfo[] = [
  {
    key: 'projects',
    name: 'Projects & tasks',
    description: 'Projects, tasks and checklists, budget and expenses, files, Excel export.',
    defaultEnabled: true,
  },
  {
    key: 'enquiries',
    name: 'Enquiries',
    description: 'Track leads from IndiaMART, Justdial, phone and referrals through quote to won or lost.',
    defaultEnabled: true,
  },
  {
    key: 'compliance',
    name: 'Compliance & renewals',
    description: 'Consent, return and statement due dates for each client, with automatic reminders.',
    defaultEnabled: true,
  },
  {
    key: 'om',
    name: 'Plant O&M logbook',
    description: 'Daily ETP/STP readings, charts, and automatic flags when a value breaks its limit.',
    defaultEnabled: true,
  },
] as const;

export const moduleKeys = MODULES.map((m) => m.key);
