import type { Role } from '@prisma/client';

// Single source of truth for who can do what. To change a role's rights, edit this map only.
export const PERMISSIONS = [
  'users:manage',
  'features:manage',
  'audit:read',
  'clients:read',
  'clients:write',
  'enquiries:read',
  'enquiries:write',
  'projects:read',
  'projects:write',
  'tasks:update', // tick tasks/subtasks done, add notes (field staff)
  'expenses:write',
  'files:write',
  'compliance:read',
  'compliance:write',
  'plants:read',
  'plants:write',
  'readings:write',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL = [...PERMISSIONS];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ADMIN: ALL,
  MANAGER: ALL.filter((p) => !['users:manage', 'features:manage', 'audit:read'].includes(p)),
  STAFF: [
    'clients:read',
    'projects:read',
    'tasks:update',
    'files:write',
    'compliance:read',
    'plants:read',
    'readings:write',
  ],
  CLIENT: ['projects:read', 'compliance:read', 'plants:read'],
};

export const can = (role: Role, permission: Permission) => ROLE_PERMISSIONS[role].includes(permission);
