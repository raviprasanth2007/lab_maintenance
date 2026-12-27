export type UserRole = 'ADMIN' | 'LAB_INCHARGE';

export interface AuthUser {
  id: string;
  employeeId: string;
  email: string;
  fullName: string;
  phone?: string | null;
  designation?: string | null;
  role: UserRole;
  isAdmin: boolean;
  laboratoryId: string | null;
  laboratory?: {
    id: string;
    code: string;
    shortName: string;
    name: string;
  } | null;
  mustChangePassword: boolean;
  lastLoginAt?: string | null;
}

export function getHomeRoute(user: AuthUser | null): string {
  if (!user) return '/login';
  return user.role === 'ADMIN' ? '/dashboard/admin' : '/dashboard/lab';
}

export function isAdminUser(user: AuthUser | null): boolean {
  return user?.role === 'ADMIN';
}
