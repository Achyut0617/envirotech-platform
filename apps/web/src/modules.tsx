import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import {
  Building2, ClipboardCheck, FolderKanban, Gauge, Inbox, LayoutDashboard, ScrollText, ToggleRight, Users,
  type LucideIcon,
} from 'lucide-react';

// The web side of the module system. Each entry = one menu item + its pages.
//   feature:    key from apps/api/src/modules/catalog.ts — hidden when an admin switches it off
//   permission: hidden for roles without it (see apps/api/src/lib/permissions.ts)
// Pages are lazy-loaded, so a module's code is only downloaded when someone opens it.

export interface AppModule {
  label: string;
  path: string;
  icon: LucideIcon;
  feature?: string;
  permission?: string;
  section?: 'main' | 'admin';
  routes: { path: string; page: LazyExoticComponent<ComponentType> }[];
}

const page = (loader: () => Promise<{ default: ComponentType }>) => lazy(loader);

export const APP_MODULES: AppModule[] = [
  {
    label: 'Dashboard', path: '/', icon: LayoutDashboard,
    routes: [{ path: '/', page: page(() => import('./pages/Dashboard')) }],
  },
  {
    label: 'Projects', path: '/projects', icon: FolderKanban, feature: 'projects', permission: 'projects:read',
    routes: [
      { path: '/projects', page: page(() => import('./pages/Projects')) },
      { path: '/projects/:id', page: page(() => import('./pages/ProjectDetail')) },
    ],
  },
  {
    label: 'Compliance', path: '/compliance', icon: ClipboardCheck, feature: 'compliance', permission: 'compliance:read',
    routes: [{ path: '/compliance', page: page(() => import('./pages/Compliance')) }],
  },
  {
    label: 'Plant O&M', path: '/plants', icon: Gauge, feature: 'om', permission: 'plants:read',
    routes: [
      { path: '/plants', page: page(() => import('./pages/Plants')) },
      { path: '/plants/:id', page: page(() => import('./pages/PlantDetail')) },
    ],
  },
  {
    label: 'Enquiries', path: '/enquiries', icon: Inbox, feature: 'enquiries', permission: 'enquiries:read',
    routes: [{ path: '/enquiries', page: page(() => import('./pages/Enquiries')) }],
  },
  {
    label: 'Clients', path: '/clients', icon: Building2, permission: 'clients:read',
    routes: [{ path: '/clients', page: page(() => import('./pages/Clients')) }],
  },
  {
    label: 'Users', path: '/settings/users', icon: Users, permission: 'users:manage', section: 'admin',
    routes: [{ path: '/settings/users', page: page(() => import('./pages/Users')) }],
  },
  {
    label: 'Modules', path: '/settings/modules', icon: ToggleRight, permission: 'features:manage', section: 'admin',
    routes: [{ path: '/settings/modules', page: page(() => import('./pages/Modules')) }],
  },
  {
    label: 'Audit log', path: '/settings/audit', icon: ScrollText, permission: 'audit:read', section: 'admin',
    routes: [{ path: '/settings/audit', page: page(() => import('./pages/Audit')) }],
  },
];
