import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Package,
  CheckCircle2,
  AlertTriangle,
  SearchX,
  Boxes,
  ClipboardList,
  Plus,
} from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { api, getApiErrorMessage } from '@/api/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle, Skeleton } from '@/components/ui';
import { EmptyState, ErrorState, KpiCard, StatusBadge } from '@/components/shared';
import { CHART_PALETTE, TOOLTIP_STYLE, getLabIdentity } from '@/components/shared/BrandMark';
import { formatDate, formatNumber, humanizeEnum } from '@/lib/utils';

export function LabDashboard() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard-lab'],
    queryFn: async () => (await api.get('/dashboards/lab')).data.data,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32 w-full rounded-[14px]" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-[12px]" />)}
        </div>
      </div>
    );
  }
  if (error || !data) return <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} />;

  const { laboratory, kpis, conditionBreakdown, lowStockItems, openIncidents, recentRequests } = data;
  const id = getLabIdentity(laboratory?.code);
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const quickActions = [
    { to: '/inventory/equipment', title: 'Add Material', desc: 'Register stock in your lab', icon: Plus },
    { to: '/requests', title: 'Request Materials', desc: 'Submit new material request', icon: ClipboardList },
    { to: '/maintenance/incidents', title: 'Report Damage', desc: 'Log damaged equipment', icon: AlertTriangle },
    { to: '/maintenance/missing', title: 'Report Missing', desc: 'Flag missing lab assets', icon: SearchX },
  ];

  return (
    <div className="space-y-6">
      {/* Storm Grey Laboratory Banner */}
      <section className="relative overflow-hidden rounded-[14px] bg-[#363B43] p-6 lg:p-7 text-[#F1EBE4] shadow-card border border-[#292D34]">
        <div className="absolute inset-0 bg-sci-pattern opacity-45 pointer-events-none" />
        <div className="absolute inset-x-0 top-0 h-[3px] bg-[#E6A375]" />
        <div className="relative z-10 flex items-start gap-4">
          <div className="rounded-[12px] bg-[#E6A375] p-3 text-[#292D34] shrink-0">
            <id.icon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E6A375]">
              {laboratory?.code || 'LAB'} · {todayLabel}
            </p>
            <h1 className="mt-1 font-display text-[26px] lg:text-[30px] font-semibold tracking-[-0.025em] leading-tight">
              {laboratory?.name || 'Laboratory Dashboard'}
            </h1>
            <p className="mt-1 text-[13px] text-[#D8D5D0]">
              Welcome back, {user?.fullName}. Manage your laboratory’s materials, incidents, and requests here.
            </p>
          </div>
        </div>
      </section>

      {/* Prominent Quick Action Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 stagger-grid">
        {quickActions.map((qa) => (
          <Link key={qa.title} to={qa.to}>
            <Card className="group h-full p-4 bg-[#F8F4EF] hover:border-[#E6A375] hover:shadow-card-hover transition-all duration-150">
              <div className="flex items-start gap-3">
                <div className="rounded-[9px] bg-[#F4DCCB] p-2 text-[#363B43] border border-[#E6B898] transition-colors group-hover:bg-[#E6A375]">
                  <qa.icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-display text-[14px] font-semibold text-[#363B43]">{qa.title}</div>
                  <div className="mt-0.5 text-xs text-[#62666D]">{qa.desc}</div>
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>

      {/* Inventory KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 stagger-grid">
        <KpiCard label="Total Materials" value={formatNumber(kpis.totalEquipment)} icon={Package} tone="storm" />
        <KpiCard label="Available Quantities" value={formatNumber(kpis.availableEquipment)} icon={CheckCircle2} tone="green" />
        <KpiCard label="Damaged / Missing" value={formatNumber(kpis.damagedEquipment + kpis.missingEquipment)} sublabel={`${kpis.damagedEquipment} damaged · ${kpis.missingEquipment} missing`} icon={AlertTriangle} tone="amber" />
        <KpiCard label="Low-Stock Alerts" value={formatNumber(kpis.lowStockCount)} sublabel={`${kpis.pendingRequests} pending · ${kpis.approvedRequests} approved`} icon={Boxes} tone="apricot" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Equipment Condition Chart</CardTitle></CardHeader>
          <CardContent className="h-[260px]">
            {conditionBreakdown.length === 0 ? (
              <EmptyState title="No equipment recorded yet" description="Add materials to visualize your laboratory condition breakdown." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={conditionBreakdown} dataKey="count" nameKey="condition" cx="50%" cy="50%" innerRadius={56} outerRadius={86} paddingAngle={2}>
                    {conditionBreakdown.map((_: unknown, idx: number) => (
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
          <CardHeader>
            <CardTitle>Low-Stock Alerts</CardTitle>
            <Link to="/inventory/equipment" className="text-xs font-medium text-[#363B43] hover:underline">My Inventory</Link>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead><tr><th className="px-4 py-2.5">Material</th><th className="px-4 py-2.5 text-right">Available</th><th className="px-4 py-2.5 text-right">Threshold</th></tr></thead>
              <tbody className="divide-y divide-[#D8D3CC]">
                {lowStockItems.length === 0 ? (
                  <tr><td colSpan={3} className="px-4 py-10 text-center text-[#62666D]">No low-stock materials.</td></tr>
                ) : lowStockItems.map((item: { id: string; availableQty: string; minStockThreshold: string; equipment: { name: string } }) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3 font-medium">{item.equipment.name}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#A74444] font-semibold">{Number(item.availableQty)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#62666D]">{Number(item.minStockThreshold)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Requests</CardTitle>
            <Link to="/requests/queue" className="text-xs font-medium text-[#363B43] hover:underline">Track all</Link>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead><tr><th className="px-4 py-2.5">Request ID</th><th className="px-4 py-2.5">Title</th><th className="px-4 py-2.5">Status</th></tr></thead>
              <tbody className="divide-y divide-[#D8D3CC]">
                {recentRequests.length === 0 ? (
                  <tr><td colSpan={3} className="px-4 py-10 text-center text-[#62666D]">No requests submitted yet.</td></tr>
                ) : recentRequests.map((r: { id: string; requestNumber: string; title: string; status: string }) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-semibold tabular-nums"><Link to={`/requests/${r.id}`} className="text-[#363B43] underline decoration-[#E6A375] underline-offset-2">{r.requestNumber}</Link></td>
                    <td className="px-4 py-3 truncate max-w-[200px]">{r.title}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader><CardTitle>Open Damage &amp; Missing Reports</CardTitle></CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead><tr><th className="px-4 py-2.5">Incident</th><th className="px-4 py-2.5">Material</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5">Date</th></tr></thead>
              <tbody className="divide-y divide-[#D8D3CC]">
                {openIncidents.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-10 text-center text-[#62666D]">No open incidents.</td></tr>
                ) : openIncidents.map((inc: { id: string; incidentNumber: string; status: string; incidentDate: string; equipment: { name: string } }) => (
                  <tr key={inc.id}>
                    <td className="px-4 py-3 font-medium tabular-nums">{inc.incidentNumber}</td>
                    <td className="px-4 py-3">{inc.equipment.name}</td>
                    <td className="px-4 py-3"><StatusBadge status={inc.status} /></td>
                    <td className="px-4 py-3 text-[#62666D]">{formatDate(inc.incidentDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
