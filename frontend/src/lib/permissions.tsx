import React from 'react';
import { AuthUser, UserRole } from '@/types/auth';

export type Permission =
  | 'dashboard:admin'
  | 'dashboard:lab'
  | 'labs:view_all'
  | 'labs:add'
  | 'inventory:view_all'
  | 'inventory:view_own'
  | 'inventory:manage_own'
  | 'incidents:report'
  | 'incidents:view_all'
  | 'requests:create'
  | 'requests:review'
  | 'requests:view_all'
  | 'requests:view_own'
  | 'reports:all'
  | 'reports:own'
  | 'po:confirm_delivery'
  | 'notifications:view'
  | 'profile:view';

/**
 * Single centralized role-permission matrix for the entire frontend UI.
 * Note: Always mirrored and strictly enforced server-side in Express middleware.
 */
const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  ADMIN: new Set<Permission>([
    'dashboard:admin',
    'labs:view_all',
    'labs:add',
    'inventory:view_all',
    'incidents:view_all',
    'requests:review',
    'requests:view_all',
    'reports:all',
    'notifications:view',
    'profile:view',
  ]),
  LAB_INCHARGE: new Set<Permission>([
    'dashboard:lab',
    'inventory:view_own',
    'inventory:manage_own',
    'incidents:report',
    'requests:create',
    'requests:view_own',
    'reports:own',
    'po:confirm_delivery',
    'notifications:view',
    'profile:view',
  ]),
};

export function can(user: AuthUser | null | undefined, permission: Permission): boolean {
  if (!user) return false;
  return ROLE_PERMISSIONS[user.role]?.has(permission) ?? false;
}

export function canAny(user: AuthUser | null | undefined, permissions: Permission[]): boolean {
  if (!user) return false;
  return permissions.some((p) => can(user, p));
}

export function Can({
  user,
  permission,
  children,
}: {
  user: AuthUser | null | undefined;
  permission: Permission;
  children: React.ReactNode;
}) {
  if (!can(user, permission)) return null;
  return <>{children}</>;
}

/**
 * Report catalog strictly filtered by user permission.
 */
export function getAuthorizedReports(user: AuthUser | null): Array<[string, string]> {
  const labReports: Array<[string, string]> = [
    ['inventory', 'Laboratory Inventory Report'],
    ['damaged', 'Damaged Equipment Report'],
    ['missing', 'Missing Equipment Report'],
    ['requests', 'Material Requests Report'],
  ];
  if (can(user, 'reports:all')) {
    return [
      ...labReports,
      ['procurement', 'Purchase Orders Report'],
      ['vendors', 'Vendor Directory Report'],
      ['budgets', 'Laboratory Budget Report'],
    ];
  }
  return labReports;
}
