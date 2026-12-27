import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '@/api/client';
import { Button, Card, Input, Label, Modal, Select } from '@/components/ui';
import { ErrorState, PageHeader, StatusBadge, TableSkeleton } from '@/components/shared';
import { getLabIdentity } from '@/components/shared/BrandMark';
import { formatDateTime, humanizeEnum } from '@/lib/utils';

export function LaboratoriesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ code: '', shortName: '', name: '', building: '', roomNumber: '', capacity: '60' });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['labs-admin'],
    queryFn: async () => (await api.get('/laboratories', { params: { includeInactive: 'true' } })).data.data,
  });

  const createMut = useMutation({
    mutationFn: () => api.post('/laboratories', { ...form, capacity: Number(form.capacity) }),
    onSuccess: () => { toast.success('Laboratory added.'); setOpen(false); qc.invalidateQueries({ queryKey: ['labs-admin'] }); },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Laboratories"
        subtitle="Institutional laboratories overview (read-only monitoring and new laboratory creation)."
        actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add Laboratory</Button>}
      />
      {isLoading ? (
        <Card><TableSkeleton /></Card>
      ) : error ? (
        <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 stagger-grid">
          {data.map((l: { id: string; code: string; shortName: string; name: string; building?: string; roomNumber?: string; users: Array<{ fullName: string }>; _count: { assets: number; requests: number; inventory: number } }) => {
            const id = getLabIdentity(l.code);
            return (
              <Card key={l.id} className="p-5 flex flex-col justify-between hover:shadow-card-hover hover:border-[#E6A375]">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="rounded-[10px] border border-[#E6B898] bg-[#F4DCCB] p-2.5 text-[#363B43]">
                      <id.icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#62666D] bg-[#E7E1D9] px-2 py-0.5 rounded-[6px]">
                      {l.code}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-[16px] font-semibold text-[#363B43] leading-snug">{l.name}</h3>
                  <p className="mt-1 text-xs text-[#62666D]">
                    {l.building || 'Campus'}{l.roomNumber ? ` · Room ${l.roomNumber}` : ''}
                  </p>
                  <p className="mt-2 text-xs text-[#62666D]">
                    In-charge: <span className="font-medium text-[#363B43]">{l.users.map((u) => u.fullName).join(', ') || 'Unassigned'}</span>
                  </p>
                </div>
                <div>
                  <div className="mt-4 pt-3 border-t border-[#D8D3CC] flex items-center justify-between text-xs text-[#62666D] tabular-nums">
                    <span><strong className="text-[#363B43]">{l._count.assets}</strong> assets</span>
                    <span><strong className="text-[#363B43]">{l._count.requests}</strong> requests</span>
                  </div>
                  <Link
                    to={`/inventory/equipment?laboratoryId=${l.id}`}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-[8px] border border-[#C8C4BE] bg-[#F8F4EF] py-2 text-xs font-medium text-[#363B43] transition-colors hover:bg-[#E7E1D9]"
                  >
                    View Laboratory <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Add Laboratory">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Code</Label><Input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="e.g., IOT" /></div>
            <div><Label>Short Name</Label><Input required value={form.shortName} onChange={(e) => setForm({ ...form, shortName: e.target.value })} placeholder="e.g., IoT Lab" /></div>
          </div>
          <div><Label>Full Laboratory Name</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="grid grid-cols-3 gap-3">
            <div><Label>Building</Label><Input value={form.building} onChange={(e) => setForm({ ...form, building: e.target.value })} /></div>
            <div><Label>Room</Label><Input value={form.roomNumber} onChange={(e) => setForm({ ...form, roomNumber: e.target.value })} /></div>
            <div><Label>Capacity</Label><Input type="number" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2"><Button variant="outline" type="button" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Create</Button></div>
        </form>
      </Modal>
    </div>
  );
}

export function UsersPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ employeeId: '', email: '', fullName: '', password: '', role: 'LAB_INCHARGE', laboratoryId: '' });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await api.get('/users', { params: { limit: 100 } })).data,
  });
  const { data: labs } = useQuery({ queryKey: ['labs-list'], queryFn: async () => (await api.get('/laboratories')).data.data });

  const createMut = useMutation({
    mutationFn: () => api.post('/users', { ...form, laboratoryId: form.role === 'ADMIN' ? null : form.laboratoryId }),
    onSuccess: () => { toast.success('Account created.'); setOpen(false); qc.invalidateQueries({ queryKey: ['users'] }); },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Lab Accounts" subtitle="Manage Central Admin and Laboratory In-charge login accounts." actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add Account</Button>} />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr>
                  <th className="px-4 py-2.5">Employee / Name</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Assigned Laboratory</th>
                  <th className="px-4 py-2.5">Last Login</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.data.map((u: { id: string; employeeId: string; fullName: string; email: string; role: string; lastLoginAt?: string; laboratory?: { shortName: string } }) => (
                  <tr key={u.id}>
                    <td className="px-4 py-2.5"><div className="font-medium text-[#363B43]">{u.fullName}</div><div className="text-[11px] text-[#62666D] tabular-nums">{u.employeeId}</div></td>
                    <td className="px-4 py-2.5">{u.email}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={u.role === 'ADMIN' ? 'APPROVED' : 'IN_USE'} /> <span className="ml-1 text-[11px] text-[#62666D]">{humanizeEnum(u.role)}</span></td>
                    <td className="px-4 py-2.5">{u.laboratory?.shortName || 'All Laboratories'}</td>
                    <td className="px-4 py-2.5 text-[#62666D]">{formatDateTime(u.lastLoginAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={open} onClose={() => setOpen(false)} title="Create User Account">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Employee ID</Label><Input required value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} /></div>
            <div><Label>Full Name</Label><Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Email</Label><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><Label>Temporary Password</Label><Input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Role</Label><Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="LAB_INCHARGE">Lab In-charge</option><option value="ADMIN">Central Admin</option></Select></div>
            {form.role === 'LAB_INCHARGE' && (
              <div><Label>Laboratory</Label><Select required value={form.laboratoryId} onChange={(e) => setForm({ ...form, laboratoryId: e.target.value })}><option value="">Select lab...</option>{(labs ?? []).map((l: { id: string; shortName: string }) => <option key={l.id} value={l.id}>{l.shortName}</option>)}</Select></div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2"><Button variant="outline" type="button" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Create</Button></div>
        </form>
      </Modal>
    </div>
  );
}

export function SettingsPage() {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get('/settings')).data.data,
  });
  const saveMut = useMutation({
    mutationFn: ({ key, value }: { key: string; value: string }) => api.put(`/settings/${key}`, { value }),
    onSuccess: () => { toast.success('Setting saved.'); qc.invalidateQueries({ queryKey: ['settings'] }); },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <PageHeader title="System Settings" subtitle="Institutional currency and default tax rate configuration." />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : (
          <div className="divide-y divide-[#E7E1D9]">
            {data.map((s: { key: string; value: string; description?: string; category: string }) => (
              <div key={s.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
                <div>
                  <div className="text-xs font-semibold text-[#363B43] font-mono">{s.key}</div>
                  <div className="text-xs text-[#62666D]">{s.description || s.category}</div>
                </div>
                <Input defaultValue={s.value} className="w-40" onBlur={(e) => { if (e.target.value !== s.value) saveMut.mutate({ key: s.key, value: e.target.value }); }} />
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function AuditLogsPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: async () => (await api.get('/audit-logs', { params: { limit: 100 } })).data,
  });
  return (
    <div className="space-y-5">
      <PageHeader title="Audit Logs" subtitle="Immutable compliance history of authentication, requests, inventory, and financial changes." />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr><th className="px-4 py-2.5">Timestamp</th><th className="px-4 py-2.5">Actor</th><th className="px-4 py-2.5">Action</th><th className="px-4 py-2.5">Entity</th><th className="px-4 py-2.5">IP</th></tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.data.map((log: { id: string; createdAt: string; action: string; entityType: string; ipAddress?: string; actor?: { fullName: string } }) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 tabular-nums text-[#62666D]">{formatDateTime(log.createdAt)}</td>
                    <td className="px-4 py-2.5 font-medium">{log.actor?.fullName || 'System'}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={log.action} /></td>
                    <td className="px-4 py-2.5">{log.entityType}</td>
                    <td className="px-4 py-2.5 tabular-nums text-[#62666D]">{log.ipAddress || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
