import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { formatINR, humanizeEnum } from '@/lib/utils';
import { getHomeRoute, isAdminUser, AuthUser } from '@/types/auth';
import { StatusBadge } from '@/components/shared';

describe('LabSphere 2-Role Frontend Utilities & Components', () => {
  it('formats INR amounts with tabular Indian numbering', () => {
    expect(formatINR(125000.5)).toContain('1,25,000.50');
    expect(formatINR(0)).toContain('0.00');
  });

  it('humanizes status enum strings cleanly', () => {
    expect(humanizeEnum('PARTIALLY_APPROVED')).toBe('Partially Approved');
    expect(humanizeEnum('REPAIR_COMPLETED')).toBe('Repair Completed');
  });

  it('routes ADMIN and LAB_INCHARGE to their dedicated dashboards', () => {
    const admin: AuthUser = {
      id: '1',
      employeeId: 'EMP-001',
      email: 'admin@labsphere.edu.in',
      fullName: 'Central Admin',
      role: 'ADMIN',
      isAdmin: true,
      laboratoryId: null,
      mustChangePassword: false,
    };
    const lab: AuthUser = {
      id: '2',
      employeeId: 'EMP-002',
      email: 'aids.lab@labsphere.edu.in',
      fullName: 'AI&DS Lab In-charge',
      role: 'LAB_INCHARGE',
      isAdmin: false,
      laboratoryId: 'lab-aids',
      mustChangePassword: false,
    };
    expect(getHomeRoute(admin)).toBe('/dashboard/admin');
    expect(isAdminUser(admin)).toBe(true);
    expect(getHomeRoute(lab)).toBe('/dashboard/lab');
    expect(isAdminUser(lab)).toBe(false);
  });

  it('renders StatusBadge with indicator dot and readable label', () => {
    render(<StatusBadge status="PARTIALLY_APPROVED" />);
    expect(screen.getByText('Partially Approved')).toBeInTheDocument();
  });
});
