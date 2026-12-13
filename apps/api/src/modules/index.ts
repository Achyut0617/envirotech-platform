import type { Express, Router } from 'express';
import { authRouter } from './auth/routes.js';
import { usersRouter } from './users/routes.js';
import { featuresRouter } from './features/routes.js';
import { requireFeature } from './features/service.js';
import { clientsRouter } from './clients/routes.js';
import { filesRouter } from './files/routes.js';
import { dashboardRouter } from './dashboard/routes.js';
import { notificationsRouter, auditRouter } from './notifications/routes.js';
import { projectsRouter } from './projects/routes.js';
import { enquiriesRouter } from './enquiries/routes.js';
import { complianceRouter } from './compliance/routes.js';
import { omRouter } from './om/routes.js';

// Always-on routes.
const core: [path: string, router: Router][] = [
  ['/api/auth', authRouter],
  ['/api/users', usersRouter],
  ['/api/features', featuresRouter],
  ['/api/clients', clientsRouter],
  ['/api/files', filesRouter],
  ['/api/dashboard', dashboardRouter],
  ['/api/notifications', notificationsRouter],
  ['/api/audit', auditRouter],
];

// Switchable modules: key must match modules/catalog.ts. A switched-off module answers 403 FEATURE_DISABLED.
const optional: [key: string, path: string, router: Router][] = [
  ['projects', '/api/projects', projectsRouter],
  ['enquiries', '/api/enquiries', enquiriesRouter],
  ['compliance', '/api/compliance', complianceRouter],
  ['om', '/api/om', omRouter],
];

export function mountModules(app: Express) {
  for (const [path, router] of core) app.use(path, router);
  for (const [key, path, router] of optional) app.use(path, requireFeature(key), router);
}
