import { RoleCode } from '@prisma/client';
import { assertLabAccess, buildLabScopeWhere } from '../../src/middleware/rbac';
import { AuthUser } from '../../src/middleware/auth';

const labUser: AuthUser = {
  id: 'u-aids',
  email: 'aids.lab@labsphere.edu.in',
  employeeId: 'EMP-002',
  fullName: 'AI&DS Lab In-charge',
  role: RoleCode.LAB_INCHARGE,
  isAdmin: false,
  laboratoryId: 'lab-aids',
  laboratoryName: 'Artificial Intelligence and Data Science Laboratory',
  laboratoryCode: 'AIDS',
  mustChangePassword: false,
};

const adminUser: AuthUser = {
  id: 'u-admin',
  email: 'admin@labsphere.edu.in',
  employeeId: 'EMP-001',
  fullName: 'Central Admin',
  role: RoleCode.ADMIN,
  isAdmin: true,
  laboratoryId: null,
  laboratoryName: null,
  laboratoryCode: null,
  mustChangePassword: false,
};

describe('2-Role RBAC & Laboratory Isolation Policy', () => {
  test('allows LAB_INCHARGE access only to assigned laboratory', () => {
    expect(() => assertLabAccess(labUser, 'lab-aids')).not.toThrow();
    expect(() => assertLabAccess(labUser, 'lab-cse')).toThrow();
  });

  test('allows ADMIN access to all laboratories', () => {
    expect(() => assertLabAccess(adminUser, 'lab-aids')).not.toThrow();
    expect(() => assertLabAccess(adminUser, 'lab-chem')).not.toThrow();
  });

  test('scopes list queries to assigned laboratory for LAB_INCHARGE', () => {
    expect(buildLabScopeWhere(labUser)).toEqual({ laboratoryId: 'lab-aids' });
    expect(buildLabScopeWhere(adminUser)).toEqual({});
    expect(() => buildLabScopeWhere(labUser, 'lab-phy')).toThrow();
  });
});
