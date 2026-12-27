import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Calculator } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '@/api/client';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader, StatusBadge, TableSkeleton } from '@/components/shared';
import { useAuth } from '@/contexts/AuthContext';
import { can } from '@/lib/permissions';
import { formatDate, formatINR, humanizeEnum } from '@/lib/utils';

export function IncidentsPage({ missingOnly = false }: { missingOnly?: boolean }) {
  const { user } = useAuth();
  const canReport = can(user, 'incidents:report');
  const isAdmin = can(user, 'incidents:view_all');
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [eqId, setEqId] = useState('');
  const [incidentType, setIncidentType] = useState(missingOnly ? 'MISSING' : 'PHYSICAL_DAMAGE');
  const [severity, setSeverity] = useState('MEDIUM');
  const [affectedQty, setAffectedQty] = useState('1');
  const [description, setDescription] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['incidents', missingOnly],
    queryFn: async () =>
      (await api.get('/incidents', { params: { limit: 100, ...(missingOnly ? { incidentType: 'MISSING' } : {}) } })).data,
  });
  const { data: catalog } = useQuery({ queryKey: ['catalog-mini'], queryFn: async () => (await api.get('/equipment-catalog', { params: { limit: 150 } })).data.data, enabled: canReport });

  const createMut = useMutation({
    mutationFn: () =>
      api.post('/incidents', {
        equipmentId: eqId,
        incidentType,
        severity,
        affectedQty: Number(affectedQty),
        incidentDate: new Date().toISOString(),
        description,
      }),
    onSuccess: () => {
      toast.success('Incident reported.');
      setOpen(false);
      qc.invalidateQueries({ queryKey: ['incidents'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const convertMut = useMutation({
    mutationFn: (id: string) => api.post(`/incidents/${id}/convert-to-request`, { priority: 'HIGH' }),
    onSuccess: () => {
      toast.success('Converted to replacement request (no duplicate stock deduction).');
      qc.invalidateQueries({ queryKey: ['incidents'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title={missingOnly ? 'Missing Equipment Reports' : 'Damage & Equipment Incidents'}
        subtitle={
          isAdmin
            ? 'Read-only monitoring of laboratory incident reports.'
            : 'Confirming updates stock atomically; converting to a replacement request prevents double deduction.'
        }
        actions={
          canReport ? (
            <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{missingOnly ? 'Report Missing' : 'Report Damage'}</Button>
          ) : undefined
        }
      />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : data.data.length === 0 ? (
          <EmptyState title="No incidents reported" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Incident #</th>
                  <th className="px-4 py-2.5 font-medium">Lab</th>
                  <th className="px-4 py-2.5 font-medium">Equipment</th>
                  <th className="px-4 py-2.5 font-medium">Type</th>
                  <th className="px-4 py-2.5 font-medium">Severity</th>
                  <th className="px-4 py-2.5">Status</th>
                  {!isAdmin && <th className="px-4 py-2.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.data.map((i: { id: string; incidentNumber: string; incidentType: string; severity: string; status: string; convertedRequestId?: string; laboratory: { code: string }; equipment: { name: string } }) => (
                  <tr key={i.id}>
                    <td className="px-4 py-2.5 font-medium tabular-nums">{i.incidentNumber}</td>
                    <td className="px-4 py-2.5">{i.laboratory.code}</td>
                    <td className="px-4 py-2.5">{i.equipment.name}</td>
                    <td className="px-4 py-2.5">{humanizeEnum(i.incidentType)}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={i.severity} /></td>
                    <td className="px-4 py-2.5"><StatusBadge status={i.status} /></td>
                    {!isAdmin && (
                      <td className="px-4 py-2.5 text-right space-x-1.5">
                        {i.status === 'CONFIRMED' && !i.convertedRequestId && (
                          <Button size="sm" onClick={() => convertMut.mutate(i.id)}>Convert to Request</Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {!isAdmin && (
        <Modal open={open} onClose={() => setOpen(false)} title="Report Equipment Incident">
          <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="space-y-4">
            <div><Label>Equipment</Label><Select required value={eqId} onChange={(e) => setEqId(e.target.value)}><option value="">Select item...</option>{(catalog ?? []).map((c: { id: string; name: string }) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
            <div className="grid grid-cols-3 gap-3">
              <div><Label>Type</Label><Select value={incidentType} onChange={(e) => setIncidentType(e.target.value)}>{['PHYSICAL_DAMAGE', 'FUNCTIONAL_FAILURE', 'ELECTRICAL_FAILURE', 'MISSING', 'BROKEN_CONSUMABLE', 'WEAR_AND_TEAR', 'OTHER'].map((t) => <option key={t} value={t}>{humanizeEnum(t)}</option>)}</Select></div>
              <div><Label>Severity</Label><Select value={severity} onChange={(e) => setSeverity(e.target.value)}>{['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((s) => <option key={s} value={s}>{s}</option>)}</Select></div>
              <div><Label>Qty</Label><Input type="number" min="1" required value={affectedQty} onChange={(e) => setAffectedQty(e.target.value)} /></div>
            </div>
            <div><Label>Description</Label><Textarea required minLength={5} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createMut.isPending}>Submit Report</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function RepairsPage() {
  const { user } = useAuth();
  const canManageRepairs = can(user, 'requests:review');
  const qc = useQueryClient();
  const [repairCost, setRepairCost] = useState('12000');
  const [replaceCost, setReplaceCost] = useState('45000');
  const [analysis, setAnalysis] = useState<{ recommendation: string; repairToReplaceRatio: string | null; reasons: string[]; disclaimer: string } | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['maintenance'],
    queryFn: async () => (await api.get('/maintenance', { params: { limit: 100 } })).data,
  });

  const completeMut = useMutation({
    mutationFn: (id: string) => api.patch(`/maintenance/${id}`, { status: 'COMPLETED', workPerformed: 'Serviced and tested OK.' }),
    onSuccess: () => {
      toast.success('Maintenance completed and asset returned to available stock.');
      qc.invalidateQueries({ queryKey: ['maintenance'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const runAnalysis = async () => {
    try {
      const res = await api.post('/maintenance/analysis', {
        estimatedRepairCost: Number(repairCost),
        replacementCost: Number(replaceCost),
      });
      setAnalysis(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Maintenance & Repair Tracking" subtitle="Active repair tickets and advisory repair-vs-replacement cost analysis." />
      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div><Label>Est. Repair Cost (INR)</Label><Input type="number" value={repairCost} onChange={(e) => setRepairCost(e.target.value)} className="w-44" /></div>
          <div><Label>Replacement Cost (INR)</Label><Input type="number" value={replaceCost} onChange={(e) => setReplaceCost(e.target.value)} className="w-44" /></div>
          <Button variant="outline" onClick={runAnalysis}><Calculator className="h-4 w-4" />Analyze Repair vs Replace</Button>
          {analysis && (
            <div className="text-xs rounded border border-[#E6B898] bg-[#F4DCCB] px-3 py-2 text-[#363B43]">
              <strong>Advisory: {analysis.recommendation}</strong> ({analysis.repairToReplaceRatio ?? 'N/A'}% ratio) — {analysis.reasons[0]}
            </div>
          )}
        </div>
      </Card>
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Record #</th>
                  <th className="px-4 py-2.5 font-medium">Lab</th>
                  <th className="px-4 py-2.5 font-medium">Technician</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium text-right">Est. Cost</th>
                  {canManageRepairs && <th className="px-4 py-2.5 font-medium text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.data.map((m: { id: string; recordNumber: string; technicianName: string; status: string; estimatedCost: string; laboratory: { code: string } }) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 font-medium tabular-nums">{m.recordNumber}</td>
                    <td className="px-4 py-2.5">{m.laboratory.code}</td>
                    <td className="px-4 py-2.5">{m.technicianName}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={m.status} /></td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(m.estimatedCost)}</td>
                    {canManageRepairs && (
                      <td className="px-4 py-2.5 text-right">
                        {m.status !== 'COMPLETED' && (
                          <Button size="sm" variant="outline" onClick={() => completeMut.mutate(m.id)}>Mark Completed</Button>
                        )}
                      </td>
                    )}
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

export function WarrantiesPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['warranties'],
    queryFn: async () => (await api.get('/maintenance/warranties', { params: { days: 180 } })).data.data,
  });
  return (
    <div className="space-y-5">
      <PageHeader title="Warranty Tracking" subtitle="Equipment warranties expiring within the next 180 days (check eligibility before replacement)." />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : data.length === 0 ? (
          <EmptyState title="No expiring warranties in the next 180 days" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Asset Tag</th>
                  <th className="px-4 py-2.5 font-medium">Equipment</th>
                  <th className="px-4 py-2.5 font-medium">Lab</th>
                  <th className="px-4 py-2.5 font-medium">Supplier</th>
                  <th className="px-4 py-2.5 font-medium">Expiry Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.map((a: { id: string; assetTag: string; warrantyExpiry: string; equipment: { name: string }; laboratory: { code: string }; supplier?: { companyName: string } }) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 font-medium tabular-nums">{a.assetTag}</td>
                    <td className="px-4 py-2.5">{a.equipment.name}</td>
                    <td className="px-4 py-2.5">{a.laboratory.code}</td>
                    <td className="px-4 py-2.5">{a.supplier?.companyName || '—'}</td>
                    <td className="px-4 py-2.5 font-medium text-[#93601D]">{formatDate(a.warrantyExpiry)}</td>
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
