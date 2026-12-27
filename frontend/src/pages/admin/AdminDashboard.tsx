import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  FlaskConical,
  Package,
  CheckCircle2,
  AlertTriangle,
  SearchX,
  ClipboardList,
  Wallet,
  Plus,
  Download,
  ArrowRight,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
  CartesianGrid,
} from 'recharts';
import { api, getApiErrorMessage } from '@/api/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle, Skeleton, Button } from '@/components/ui';
import { EmptyState, ErrorState, KpiCard, StatusBadge } from '@/components/shared';
import { CHART_PALETTE, TOOLTIP_STYLE, getLabIdentity } from '@/components/shared/BrandMark';
import { formatDate, formatINR, formatNumber, humanizeEnum } from '@/lib/utils';

export function AdminDashboard() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard-admin'],
    queryFn: async () => (await api.get('/dashboards/admin')).data.data,
  });
  const { data: labs } = useQuery({
    queryKey: ['labs-list'],
    queryFn: async () =>
      (await api.get('/laboratories')).data.data as Array<{
        id: string;
        code: string;
        shortName: string;
        name: string;
        building?: string;
        roomNumber?: string;
        _count: { assets: number; requests: number };
      }>,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-36 w-full rounded-[14px]" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-[12px]" />)}
        </div>
      </div>
    );
  }
  if (error || !data) return <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} />;

  const { kpis, charts, recentRequests } = data;
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Storm Grey Welcome Banner */}
      <section className="relative overflow-hidden rounded-[14px] bg-[#363B43] p-6 lg:p-8 text-[#F1EBE4] shadow-card border border-[#292D34]">
        <div className="absolute inset-0 bg-sci-pattern opacity-45 pointer-events-none" />
        <div className="absolute inset-x-0 top-0 h-[3px] bg-[#E6A375]" />
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E6A375]">
              Administrative Workspace · {todayLabel}
            </p>
            <h1 className="mt-1.5 font-display text-[28px] lg:text-[32px] font-semibold tracking-[-0.025em] leading-tight">
              Welcome, {user?.fullName || 'Central Admin'}
            </h1>
            <p className="mt-1.5 text-[14px] text-[#D8D5D0] max-w-xl">
              Monitor inventory health across all laboratories (read-only), review incoming material
              requests, and export institutional reports.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link to="/admin/laboratories">
              <Button>
                <Plus className="h-4 w-4" />Add Laboratory
              </Button>
            </Link>
            <Link to="/reports">
              <Button variant="outline" className="bg-[#454B54] border-[#5D6470] text-[#F1EBE4] hover:bg-[#525964]">
                <Download className="h-4 w-4" />Download Report
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 stagger-grid">
        <KpiCard label="Total Laboratories" value={formatNumber(kpis.totalLaboratories)} sublabel="Active college labs" icon={FlaskConical} tone="apricot" />
        <KpiCard label="Total Inventory Units" value={formatNumber(kpis.totalEquipment)} sublabel="Monitored read-only" icon={Package} tone="storm" />
        <KpiCard label="Available Materials" value={formatNumber(kpis.availableEquipment)} icon={CheckCircle2} tone="green" />
        <KpiCard label="Pending Requests" value={formatNumber(kpis.pendingRequests)} sublabel="Awaiting review" icon={ClipboardList} tone="amber" />
      </div>

      {/* Secondary Metrics Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4 flex items-center justify-between bg-[#F8F4EF]">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#62666D]">Damaged Materials</div>
            <div className="mt-1 font-display text-2xl font-bold text-[#93601D] tabular-nums">{kpis.damagedEquipment}</div>
          </div>
          <AlertTriangle className="h-4 w-4 text-[#93601D]" />
        </Card>
        <Card className="p-4 flex items-center justify-between bg-[#F8F4EF]">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#62666D]">Missing Materials</div>
            <div className="mt-1 font-display text-2xl font-bold text-[#A74444] tabular-nums">{kpis.missingEquipment}</div>
          </div>
          <SearchX className="h-4 w-4 text-[#A74444]" />
        </Card>
        <Card className="p-4 flex items-center justify-between bg-[#F8F4EF]">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#62666D]">Approved Requests</div>
            <div className="mt-1 font-display text-2xl font-bold text-[#3F7652] tabular-nums">{kpis.approvedRequests}</div>
          </div>
          <CheckCircle2 className="h-4 w-4 text-[#3F7652]" />
        </Card>
        <Card className="p-4 flex items-center justify-between bg-[#F8F4EF]">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#62666D]">Inventory Value</div>
            <div className="mt-1 font-display text-2xl font-bold text-[#363B43] tabular-nums">{formatINR(kpis.totalInventoryValue)}</div>
          </div>
          <Wallet className="h-4 w-4 text-[#C77B4D]" />
        </Card>
      </div>

      {/* Laboratory Overview Cards */}
      {(labs ?? []).length > 0 && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-[18px] font-semibold text-[#363B43]">Laboratory Overview</h2>
            <Link to="/admin/laboratories" className="text-xs font-medium text-[#62666D] hover:text-[#363B43] inline-flex items-center gap-1">
              All laboratories <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 stagger-grid">
            {labs!.map((lab) => {
              const id = getLabIdentity(lab.code);
              const dist = charts.labEquipmentDistribution.find((d: { laboratory: string }) => d.laboratory === lab.shortName);
              return (
                <Card key={lab.id} className="p-5 hover:shadow-card-hover hover:border-[#E6A375] flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="rounded-[10px] border border-[#E6B898] bg-[#F4DCCB] p-2.5 text-[#363B43]">
                        <id.icon className="h-4 w-4" />
                      </div>
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#62666D] bg-[#E7E1D9] px-2 py-0.5 rounded-[6px]">
                        {lab.code}
                      </span>
                    </div>
                    <h3 className="mt-3.5 font-display text-[15px] font-semibold text-[#363B43] truncate">{lab.shortName}</h3>
                    <p className="mt-0.5 text-xs text-[#62666D] truncate">{lab.building || 'Campus'} {lab.roomNumber ? `· ${lab.roomNumber}` : ''}</p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#D8D3CC] grid grid-cols-3 gap-2 text-center tabular-nums text-[11px]">
                    <div><div className="font-semibold text-[#3F7652]">{dist?.available ?? 0}</div><div className="text-[#777D85]">Avail</div></div>
                    <div><div className="font-semibold text-[#93601D]">{dist?.damaged ?? 0}</div><div className="text-[#777D85]">Dmg</div></div>
                    <div><div className="font-semibold text-[#A74444]">{dist?.missing ?? 0}</div><div className="text-[#777D85]">Miss</div></div>
                  </div>
                  <Link to={`/inventory/equipment?laboratoryId=${lab.id}`} className="mt-3 inline-flex items-center justify-center gap-1 rounded-[8px] border border-[#C8C4BE] bg-[#F8F4EF] py-1.5 text-xs font-medium text-[#363B43] transition-colors hover:bg-[#E7E1D9]">
                    View Laboratory <ArrowRight className="h-3 w-3" />
                  </Link>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* Analytics Section */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Laboratory-wise Inventory Distribution</CardTitle><span className="text-[11px] text-[#777D85]">Live Units</span></CardHeader>
          <CardContent className="h-[275px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.labEquipmentDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D8D3CC" vertical={false} />
                <XAxis dataKey="laboratory" tick={{ fontSize: 11, fill: '#62666D' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#62666D' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="available" name="Available" fill="#E6A375" radius={[4, 4, 0, 0]} />
                <Bar dataKey="damaged" name="Damaged" fill="#93601D" radius={[4, 4, 0, 0]} />
                <Bar dataKey="missing" name="Missing" fill="#A74444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Material Condition Breakdown</CardTitle><span className="text-[11px] text-[#777D85]">Asset Share</span></CardHeader>
          <CardContent className="h-[275px]">
            {charts.conditionBreakdown.length === 0 ? (
              <EmptyState title="No materials recorded yet" description="Condition distribution updates automatically once laboratories add materials." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={charts.conditionBreakdown} dataKey="count" nameKey="condition" cx="50%" cy="50%" innerRadius={60} outerRadius={92} paddingAngle={2}>
                    {charts.conditionBreakdown.map((_: unknown, idx: number) => (
                      <Cell key={idx} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: number, name: string) => [val, humanizeEnum(name)]} />
                  <Legend formatter={(val: string) => humanizeEnum(val)} wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Request Status Distribution</CardTitle><span className="text-[11px] text-[#777D85]">Count</span></CardHeader>
          <CardContent className="h-[275px]">
            {charts.requestStatusDistribution.length === 0 ? (
              <EmptyState title="No requests submitted yet" description="Status breakdowns appear once laboratories submit material requests." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.requestStatusDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8D3CC" vertical={false} />
                  <XAxis dataKey="status" tick={{ fontSize: 10, fill: '#62666D' }} tickFormatter={(v) => humanizeEnum(v)} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#62666D' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: number) => [val, 'Requests']} />
                  <Bar dataKey="count" name="Requests" fill="#363B43" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Monthly Expenditure Trend</CardTitle><span className="text-[11px] text-[#777D85]">INR</span></CardHeader>
          <CardContent className="h-[275px]">
            {charts.monthlyExpenditure.length === 0 ? (
              <EmptyState title="No expenditure recorded yet" description="Recorded invoices will populate the monthly trend chart." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={charts.monthlyExpenditure}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8D3CC" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#62666D' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#62666D' }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${(v / 100000).toFixed(1)}L`} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: number) => formatINR(v)} />
                  <Line type="monotone" dataKey="amount" name="Expenditure" stroke="#E6A375" strokeWidth={2.5} dot={{ r: 4, fill: '#363B43', stroke: '#F1EBE4', strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Requests Table */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Material Requests</CardTitle>
          <Link to="/requests/queue" className="text-xs font-medium text-[#363B43] hover:underline">Review Queue</Link>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr>
                <th className="px-4 py-3">Request ID</th>
                <th className="px-4 py-3">Laboratory</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Est. Amount</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8D3CC]">
              {recentRequests.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-[#62666D]">No material requests submitted yet.</td></tr>
              ) : recentRequests.map((r: { id: string; requestNumber: string; priority: string; status: string; totalEstimatedAmount: string; createdAt: string; laboratory: { shortName: string } }) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-semibold tabular-nums text-[#363B43]">{r.requestNumber}</td>
                  <td className="px-4 py-3">{r.laboratory.shortName}</td>
                  <td className="px-4 py-3"><StatusBadge status={r.priority} /></td>
                  <td className="px-4 py-3 text-[#62666D]">{formatDate(r.createdAt)}</td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium">{formatINR(r.totalEstimatedAmount)}</td>
                  <td className="px-4 py-3 text-right">
                    <Link to={`/requests/${r.id}`}><Button size="sm" variant="outline">Review</Button></Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
