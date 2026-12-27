import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Printer, CheckCheck, ShieldAlert, FileQuestion } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '@/api/client';
import { useAuth } from '@/contexts/AuthContext';
import { getAuthorizedReports } from '@/lib/permissions';
import { Button, Card, Input, Label, Select } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader, TableSkeleton } from '@/components/shared';
import { formatDateTime, humanizeEnum } from '@/lib/utils';

export function ReportsPage() {
  const { user } = useAuth();
  const reportTypes = getAuthorizedReports(user);
  const [reportType, setReportType] = useState(reportTypes[0][0]);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['report', reportType],
    queryFn: async () => (await api.get(`/reports/${reportType}`)).data.data as { title: string; headers: string[]; rows: Array<Record<string, unknown>> },
  });

  const exportFile = async (format: 'csv' | 'xlsx') => {
    try {
      const res = await api.get(`/reports/${reportType}/export`, {
        params: { format },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `labsphere-${reportType}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Filtered institutional reports exported directly from live MySQL records."
        actions={
          <>
            <Button variant="outline" onClick={() => exportFile('csv')}><Download className="h-4 w-4" />CSV</Button>
            <Button variant="outline" onClick={() => exportFile('xlsx')}><Download className="h-4 w-4" />Excel</Button>
            <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" />Print</Button>
          </>
        }
      />
      <Card className="p-4 flex flex-wrap items-center gap-3 no-print">
        <Label className="mb-0">Report Type</Label>
        <Select className="max-w-xs" value={reportType} onChange={(e) => setReportType(e.target.value)}>
          {reportTypes.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
        </Select>
      </Card>
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : !data?.rows.length ? (
          <EmptyState title="No data in this report" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr>{data.headers.map((h) => <th key={h} className="px-4 py-2.5 font-medium whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.rows.slice(0, 150).map((row, idx) => (
                  <tr key={idx}>{data.headers.map((h) => <td key={h} className="px-4 py-2 whitespace-nowrap tabular-nums">{String(row[h] ?? '—')}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export function NotificationsPage() {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications')).data.data as { notifications: Array<{ id: string; title: string; message: string; type: string; isRead: boolean; createdAt: string }>; unreadCount: number },
  });

  const markAllMut = useMutation({
    mutationFn: () => api.post('/notifications/read-all'),
    onSuccess: () => {
      toast.success('All notifications marked read.');
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['notifications-unread'] });
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        subtitle={`${data?.unreadCount ?? 0} unread alerts`}
        actions={<Button variant="outline" onClick={() => markAllMut.mutate()}><CheckCheck className="h-4 w-4" />Mark All Read</Button>}
      />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : !data?.notifications.length ? (
          <EmptyState title="No notifications" description="You are all caught up." />
        ) : (
          <div className="divide-y divide-[#E7E1D9]">
            {data.notifications.map((n) => (
              <div key={n.id} className={`p-4 flex items-start justify-between gap-3 ${n.isRead ? '' : 'bg-[#F4DCCB]/50'}`}>
                <div>
                  <div className="text-sm font-medium text-[#363B43]">{n.title}</div>
                  <p className="text-xs text-[#62666D] mt-0.5">{n.message}</p>
                  <p className="text-[11px] text-[#777D85] mt-1">{humanizeEnum(n.type)} · {formatDateTime(n.createdAt)}</p>
                </div>
                {!n.isRead && <span className="h-2 w-2 rounded-full bg-[#E6A375] mt-2 shrink-0" />}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function ProfilePage() {
  const { user, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const onChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      toast.success('Password changed. Please sign in again.');
      await logout();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title="My Profile" subtitle="Account details and password security." />
      <Card className="p-5 grid sm:grid-cols-2 gap-4 text-sm">
        <div><span className="text-xs text-[#62666D] block">Full Name</span><span className="font-medium">{user?.fullName}</span></div>
        <div><span className="text-xs text-[#62666D] block">Employee ID</span><span className="font-medium tabular-nums">{user?.employeeId}</span></div>
        <div><span className="text-xs text-[#62666D] block">Email</span><span className="font-medium">{user?.email}</span></div>
        <div><span className="text-xs text-[#62666D] block">Role</span><span className="font-medium">{user?.role === 'ADMIN' ? 'Central Admin' : `Lab In-charge (${user?.laboratory?.shortName || 'Unassigned'})`}</span></div>
      </Card>
      <Card className="p-5">
        <h3 className="text-sm font-semibold text-[#363B43] mb-3">Change Password</h3>
        <form onSubmit={onChangePassword} className="space-y-3">
          <div><Label>Current Password</Label><Input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></div>
          <div><Label>New Password (min 8 chars, mixed case + digit)</Label><Input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div>
          <Button type="submit">Update Password</Button>
        </form>
      </Card>
    </div>
  );
}

export function HelpPage() {
  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader title="Help & Documentation" subtitle="Quick reference for LabSphere workflows and API docs." />
      <Card className="p-5 space-y-3 text-sm text-[#363B43]">
        <p><strong>Material Request Lifecycle:</strong> Draft → Submitted → Under Review → Approved / Partially Approved / Rejected / Clarification Required → Ordered → Partially Delivered / Delivered → Completed.</p>
        <p><strong>Repair Request Lifecycle:</strong> Submitted → Under Review → Approved → Under Repair → Repair Completed.</p>
        <p><strong>Goods Receipt Integrity:</strong> Inventory balances increase only after a physical Goods Receipt Note (GRN) records accepted quantities inside an atomic MySQL transaction protected by an Idempotency-Key.</p>
        <p><strong>API Documentation:</strong> Interactive OpenAPI/Swagger UI is available at <code className="rounded bg-[#E7E1D9] px-1.5 py-0.5 text-xs">/api/v1/docs</code>.</p>
      </Card>
    </div>
  );
}

export function AccessDeniedPage() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <ShieldAlert className="h-10 w-10 text-[#A74444]" />
      <h1 className="mt-3 text-xl font-semibold text-[#363B43]">Access Denied</h1>
      <p className="mt-1 text-sm text-[#62666D] max-w-sm">You do not have permission to view this resource. Contact your Super Admin if you believe this is an error.</p>
      <Link to="/" className="mt-5"><Button>Return Home</Button></Link>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <FileQuestion className="h-10 w-10 text-[#777D85]" />
      <h1 className="mt-3 text-xl font-semibold text-[#363B43]">Page Not Found</h1>
      <p className="mt-1 text-sm text-[#62666D]">The requested route does not exist in LabSphere.</p>
      <Link to="/" className="mt-5"><Button>Return Home</Button></Link>
    </div>
  );
}
