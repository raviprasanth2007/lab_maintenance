import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Eye, Trash2, AlertTriangle, CheckCircle2, ShoppingCart, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '@/api/client';
import { useAuth } from '@/contexts/AuthContext';
import { can } from '@/lib/permissions';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader, PaginationControls, StatusBadge, TableSkeleton } from '@/components/shared';
import { formatDate, formatDateTime, formatINR, humanizeEnum } from '@/lib/utils';

type DraftLine = {
  equipmentId: string;
  itemName: string;
  damagedOrMissingQty: string;
  requestedQty: string;
  estimatedUnitPrice: string;
};

export function RequestsListPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const isAdmin = can(user, 'requests:review');
  const canCreate = can(user, 'requests:create');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState(false);

  const [labId, setLabId] = useState(user?.laboratoryId || '');
  const [requestType, setRequestType] = useState('NEW_EQUIPMENT');
  const [priority, setPriority] = useState('NORMAL');
  const [title, setTitle] = useState('');
  const [requiredDate, setRequiredDate] = useState('');
  const [justification, setJustification] = useState('');
  const [dupWarning, setDupWarning] = useState<string | null>(null);
  const [lines, setLines] = useState<DraftLine[]>([
    { equipmentId: '', itemName: '', damagedOrMissingQty: '0', requestedQty: '1', estimatedUnitPrice: '0' },
  ]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['requests', page, search, status],
    queryFn: async () => (await api.get('/requests', { params: { page, limit: 20, search: search || undefined, status: status || undefined } })).data,
  });
  const { data: labs } = useQuery({ queryKey: ['labs-list'], queryFn: async () => (await api.get('/laboratories')).data.data, enabled: isAdmin });
  const { data: catalog } = useQuery({ queryKey: ['catalog-mini'], queryFn: async () => (await api.get('/equipment-catalog', { params: { limit: 150 } })).data.data, enabled: canCreate });

  const totalPreview = lines.reduce((s, l) => s + Number(l.requestedQty || 0) * Number(l.estimatedUnitPrice || 0), 0);

  const createMut = useMutation({
    mutationFn: (override: boolean) =>
      api.post('/requests', {
        laboratoryId: isAdmin ? labId : user?.laboratoryId,
        requestType,
        priority,
        title,
        justification,
        requiredDate: requiredDate ? new Date(requiredDate).toISOString() : null,
        submitImmediately: true,
        duplicateOverride: override,
        duplicateReason: override ? 'Proceeded after reviewing duplicate warning' : undefined,
        items: lines.map((l) => ({
          equipmentId: l.equipmentId || null,
          itemName: l.itemName,
          damagedOrMissingQty: Number(l.damagedOrMissingQty || 0),
          requestedQty: Number(l.requestedQty),
          estimatedUnitPrice: Number(l.estimatedUnitPrice),
        })),
      }),
    onSuccess: () => {
      toast.success('Request submitted to Central Admin for review.');
      setOpen(false);
      setDupWarning(null);
      setTitle('');
      setJustification('');
      setLines([{ equipmentId: '', itemName: '', damagedOrMissingQty: '0', requestedQty: '1', estimatedUnitPrice: '0' }]);
      qc.invalidateQueries({ queryKey: ['requests'] });
    },
    onError: (err) => {
      const msg = getApiErrorMessage(err);
      if (msg.toLowerCase().includes('duplicate')) setDupWarning(msg);
      else toast.error(msg);
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title={isAdmin ? 'Material Requests' : 'My Material & Repair Requests'}
        subtitle={
          isAdmin
            ? 'Review incoming laboratory material requests and update authorized statuses.'
            : 'Multi-item material replenishment, replacement, and repair requests.'
        }
        actions={
          canCreate ? (
            <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Request Materials</Button>
          ) : undefined
        }
      />

      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <Input placeholder="Search request number or title..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All Statuses</option>
            {['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED', 'ORDERED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'UNDER_REPAIR', 'REPAIR_COMPLETED', 'COMPLETED', 'CANCELLED'].map((s) => (
              <option key={s} value={s}>{humanizeEnum(s)}</option>
            ))}
          </Select>
        </div>
      </Card>

      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : data.data.length === 0 ? (
          <EmptyState title="No requests found" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                  <tr>
                    <th className="px-4 py-2.5">Request #</th>
                    <th className="px-4 py-2.5">Title / Lab</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Priority</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Est. Total</th>
                    <th className="px-4 py-2.5 text-right">Approved</th>
                    <th className="px-4 py-2.5 text-right">Open</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E1D9]">
                  {data.data.map((r: { id: string; requestNumber: string; title: string; requestType: string; priority: string; status: string; totalEstimatedAmount: string; totalApprovedAmount: string; laboratory: { shortName: string } }) => (
                    <tr key={r.id} className="hover:bg-[#E7E1D9]">
                      <td className="px-4 py-2.5 font-medium tabular-nums">{r.requestNumber}</td>
                      <td className="px-4 py-2.5"><div className="font-medium text-[#363B43]">{r.title}</div><div className="text-[11px] text-[#62666D]">{r.laboratory.shortName}</div></td>
                      <td className="px-4 py-2.5 text-[#62666D]">{humanizeEnum(r.requestType)}</td>
                      <td className="px-4 py-2.5"><StatusBadge status={r.priority} /></td>
                      <td className="px-4 py-2.5"><StatusBadge status={r.status} /></td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(r.totalEstimatedAmount)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-medium text-[#363B43]">{Number(r.totalApprovedAmount) > 0 ? formatINR(r.totalApprovedAmount) : '—'}</td>
                      <td className="px-4 py-2.5 text-right"><Link to={`/requests/${r.id}`}><Button variant="outline" size="sm"><Eye className="h-3.5 w-3.5" />Open</Button></Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationControls page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} onPageChange={setPage} />
          </>
        )}
      </Card>

      {canCreate && (
        <Modal open={open} onClose={() => { setOpen(false); setDupWarning(null); }} title="New Material / Repair Request" wide>
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(false); }} className="space-y-4">
          {dupWarning && (
            <div className="rounded-lg border border-[#DEC49A] bg-[#F4E4CB] p-3 text-xs text-[#78350F] flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p>{dupWarning}</p>
                <Button type="button" size="sm" variant="outline" onClick={() => createMut.mutate(true)}>Proceed with Override</Button>
              </div>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            {isAdmin ? (
              <div><Label>Laboratory</Label><Select required value={labId} onChange={(e) => setLabId(e.target.value)}><option value="">Select lab...</option>{(labs ?? []).map((l: { id: string; shortName: string; name: string }) => <option key={l.id} value={l.id}>{l.shortName} — {l.name}</option>)}</Select></div>
            ) : (
              <div><Label>Laboratory</Label><Input value={user?.laboratory?.name || ''} disabled /></div>
            )}
            <div><Label>Request Type</Label><Select value={requestType} onChange={(e) => setRequestType(e.target.value)}>{['NEW_EQUIPMENT', 'DAMAGED_REPLACEMENT', 'MISSING_REPLACEMENT', 'REPAIR', 'CONSUMABLE_REPLENISHMENT', 'LAB_UPGRADE'].map((t) => <option key={t} value={t}>{humanizeEnum(t)}</option>)}</Select></div>
            <div><Label>Priority</Label><Select value={priority} onChange={(e) => setPriority(e.target.value)}>{['LOW', 'NORMAL', 'HIGH', 'CRITICAL'].map((p) => <option key={p} value={p}>{p}</option>)}</Select></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2"><Label>Request Title</Label><Input required minLength={4} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Replacement Keyboards & Cat6 Cables" /></div>
            <div><Label>Required Date</Label><Input type="date" value={requiredDate} onChange={(e) => setRequiredDate(e.target.value)} /></div>
          </div>

          <div className="border-t border-[#E7E1D9] pt-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#363B43]">Request Items ({lines.length})</span>
              <Button type="button" size="sm" variant="outline" onClick={() => setLines([...lines, { equipmentId: '', itemName: '', damagedOrMissingQty: '0', requestedQty: '1', estimatedUnitPrice: '0' }])}>
                <Plus className="h-3.5 w-3.5" />Add Item
              </Button>
            </div>
            {lines.map((line, idx) => (
              <div key={idx} className="grid gap-2 sm:grid-cols-12 items-end rounded-lg border border-[#C8C4BE] bg-[#F8F4EF] p-3">
                <div className="sm:col-span-4">
                  <Label>Equipment (Catalog)</Label>
                  <Select value={line.equipmentId} onChange={(e) => {
                    const id = e.target.value;
                    const found = (catalog ?? []).find((c: { id: string; name: string; referencePrice: string }) => c.id === id);
                    const next = [...lines];
                    next[idx] = { ...next[idx], equipmentId: id, itemName: found ? found.name : next[idx].itemName, estimatedUnitPrice: found ? found.referencePrice : next[idx].estimatedUnitPrice };
                    setLines(next);
                  }}>
                    <option value="">Custom item...</option>
                    {(catalog ?? []).map((c: { id: string; name: string }) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </div>
                <div className="sm:col-span-3"><Label>Item Name</Label><Input required value={line.itemName} onChange={(e) => { const n = [...lines]; n[idx].itemName = e.target.value; setLines(n); }} /></div>
                <div className="sm:col-span-2"><Label>Qty</Label><Input type="number" min="1" required value={line.requestedQty} onChange={(e) => { const n = [...lines]; n[idx].requestedQty = e.target.value; setLines(n); }} /></div>
                <div className="sm:col-span-2"><Label>Est. Price</Label><Input type="number" min="0" step="0.01" required value={line.estimatedUnitPrice} onChange={(e) => { const n = [...lines]; n[idx].estimatedUnitPrice = e.target.value; setLines(n); }} /></div>
                <div className="sm:col-span-1 flex justify-end">
                  {lines.length > 1 && (
                    <Button type="button" size="icon" variant="ghost" onClick={() => setLines(lines.filter((_, i) => i !== idx))}><Trash2 className="h-4 w-4 text-[#A74444]" /></Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div><Label>Reason for Request</Label><Textarea required minLength={10} value={justification} onChange={(e) => setJustification(e.target.value)} placeholder="Explain why these materials are required..." /></div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-[#62666D]">Estimated Total (Preview): <strong className="text-[#363B43] font-display text-sm">{formatINR(totalPreview)}</strong></span>
            <div className="flex gap-2">
              <Button variant="outline" type="button" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createMut.isPending}>{createMut.isPending ? 'Submitting...' : 'Submit Request'}</Button>
            </div>
          </div>
        </form>
      </Modal>
      )}
    </div>
  );
}

export function RequestDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isAdmin = can(user, 'requests:review');
  const canResubmit = can(user, 'requests:create');

  const [comments, setComments] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [budgetId, setBudgetId] = useState('');
  const [overrides, setOverrides] = useState<Record<string, { approvedQty: string; approvedUnitPrice: string; adjustmentNotes: string }>>({});
  const [poModal, setPoModal] = useState(false);
  const [vendorId, setVendorId] = useState('');

  const { data: pr, isLoading, error, refetch } = useQuery({
    queryKey: ['request-detail', id],
    queryFn: async () => (await api.get(`/requests/${id}`)).data.data,
    enabled: Boolean(id),
  });
  const { data: vendors } = useQuery({
    queryKey: ['vendors-mini'],
    queryFn: async () => (await api.get('/vendors', { params: { limit: 100 } })).data.data,
    enabled: isAdmin,
  });

  const reviewMut = useMutation({
    mutationFn: (action: string) => {
      const itemsPayload = pr.items.map((item: { id: string; requestedQty: string; estimatedUnitPrice: string }) => {
        const ov = overrides[item.id];
        return {
          itemId: item.id,
          approvedQty: Number(ov?.approvedQty ?? item.requestedQty),
          approvedUnitPrice: Number(ov?.approvedUnitPrice ?? item.estimatedUnitPrice),
          adjustmentNotes: ov?.adjustmentNotes || undefined,
        };
      });
      return api.post(`/requests/${id}/review`, {
        action,
        comments: comments || undefined,
        rejectionReason: action === 'REJECT' ? rejectionReason : undefined,
        budgetId: budgetId || pr.budgetId || pr.labBudgets?.[0]?.id || undefined,
        items: action === 'APPROVE' || action === 'PARTIALLY_APPROVE' ? itemsPayload : undefined,
      });
    },
    onSuccess: () => {
      toast.success('Request updated successfully.');
      setComments('');
      setRejectionReason('');
      qc.invalidateQueries({ queryKey: ['request-detail', id] });
      qc.invalidateQueries({ queryKey: ['requests'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const createPoMut = useMutation({
    mutationFn: () =>
      api.post('/purchase-orders', {
        vendorId,
        requestId: pr.id,
        budgetId: pr.budgetId || pr.labBudgets?.[0]?.id || null,
        issueImmediately: true,
        items: pr.items
          .filter((i: { approvedQty?: string; requestedQty: string }) => Number(i.approvedQty ?? i.requestedQty) > 0)
          .map((i: { id: string; equipmentId?: string; itemName: string; unitOfMeasurement: string; approvedQty?: string; requestedQty: string; approvedUnitPrice?: string; estimatedUnitPrice: string }) => ({
            requestItemId: i.id,
            laboratoryId: pr.laboratoryId,
            equipmentId: i.equipmentId || null,
            itemName: i.itemName,
            unitOfMeasurement: i.unitOfMeasurement,
            orderedQty: Number(i.approvedQty ?? i.requestedQty),
            unitPrice: Number(i.approvedUnitPrice ?? i.estimatedUnitPrice),
            discountPercent: 0,
            taxRate: 18,
          })),
      }),
    onSuccess: () => {
      toast.success('Purchase Order created and issued.');
      setPoModal(false);
      qc.invalidateQueries({ queryKey: ['request-detail', id] });
      navigate('/procurement/orders');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const resubmitMut = useMutation({
    mutationFn: () => api.post(`/requests/${id}/resubmit`, { comments: comments || 'Clarification provided by laboratory' }),
    onSuccess: () => {
      toast.success('Request resubmitted to Central Admin.');
      setComments('');
      qc.invalidateQueries({ queryKey: ['request-detail', id] });
      qc.invalidateQueries({ queryKey: ['requests'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  if (isLoading) return <TableSkeleton rows={6} />;
  if (error || !pr) return <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} />;

  const hasAdminAction =
    isAdmin &&
    (pr.status === 'SUBMITTED' ||
      pr.status === 'UNDER_REVIEW' ||
      (pr.status === 'APPROVED' && pr.requestType === 'REPAIR') ||
      pr.status === 'UNDER_REPAIR' ||
      ((pr.status === 'APPROVED' || pr.status === 'PARTIALLY_APPROVED') && pr.requestType !== 'REPAIR'));

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${pr.requestNumber} — ${pr.title}`}
        subtitle={`${pr.laboratory.name} · Submitted ${formatDate(pr.submittedAt || pr.createdAt)}`}
        actions={<StatusBadge status={pr.status} className="text-xs px-3 py-1" />}
      />

      {pr.duplicateWarnings?.length > 0 && (
        <div className="rounded-lg border border-[#DEC49A] bg-[#F4E4CB] p-3.5 text-xs text-[#78350F] flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Duplicate warning: Active request(s) exist for overlapping equipment ({pr.duplicateWarnings.map((d: { requestNumber: string }) => d.requestNumber).join(', ')}).</span>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card className="p-5 grid sm:grid-cols-4 gap-4 text-xs">
            <div><span className="text-[#62666D] block">Requested By</span><span className="font-semibold text-[#363B43]">{pr.requestedBy.fullName}</span></div>
            <div><span className="text-[#62666D] block">Request Type</span><span className="font-semibold text-[#363B43]">{humanizeEnum(pr.requestType)}</span></div>
            <div><span className="text-[#62666D] block">Estimated Total</span><span className="font-semibold tabular-nums">{formatINR(pr.totalEstimatedAmount)}</span></div>
            <div><span className="text-[#62666D] block">Approved Total</span><span className="font-semibold tabular-nums text-[#363B43]">{Number(pr.totalApprovedAmount) > 0 ? formatINR(pr.totalApprovedAmount) : '—'}</span></div>
            <div className="sm:col-span-4 border-t border-[#E7E1D9] pt-3">
              <span className="text-[#62666D] block mb-1">Justification</span>
              <p className="text-[#363B43] leading-relaxed">{pr.justification}</p>
            </div>
            {pr.rejectionReason && (
              <div className="sm:col-span-4 rounded-lg border border-[#DCBBBB] bg-[#F3DADA] p-3 text-[#991B1B]">
                <strong>Rejection Reason:</strong> {pr.rejectionReason}
              </div>
            )}
          </Card>

          <Card>
            <div className="border-b border-[#E7E1D9] px-5 py-3 text-sm font-semibold">Line Items (Original vs Approved Quantities)</div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#E7E1D9] border-b border-[#C8C4BE] text-[#62666D]">
                  <tr>
                    <th className="px-4 py-2">Item</th>
                    <th className="px-4 py-2 text-right">Stock</th>
                    <th className="px-4 py-2 text-right">Req.</th>
                    <th className="px-4 py-2 text-right">Approved Qty</th>
                    <th className="px-4 py-2 text-right">Approved Price</th>
                    <th className="px-4 py-2 text-right">Ord / Rcvd</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E1D9]">
                  {pr.items.map((item: { id: string; itemName: string; currentStockSnapshot: string; requestedQty: string; approvedQty?: string; estimatedUnitPrice: string; approvedUnitPrice?: string; orderedQty: string; receivedQty: string }) => {
                    const editable = isAdmin && pr.status === 'UNDER_REVIEW' && pr.requestType !== 'REPAIR';
                    const ov = overrides[item.id] ?? {
                      approvedQty: item.approvedQty ?? item.requestedQty,
                      approvedUnitPrice: item.approvedUnitPrice ?? item.estimatedUnitPrice,
                      adjustmentNotes: '',
                    };
                    return (
                      <tr key={item.id}>
                        <td className="px-4 py-2.5 font-medium">{item.itemName}<div className="text-[11px] text-[#777D85]">Est: {formatINR(item.estimatedUnitPrice)}</div></td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{Number(item.currentStockSnapshot)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-medium">{Number(item.requestedQty)}</td>
                        <td className="px-4 py-2.5 text-right">
                          {editable ? (
                            <Input className="h-8 w-20 ml-auto text-right" type="number" min="0" value={ov.approvedQty} onChange={(e) => setOverrides({ ...overrides, [item.id]: { ...ov, approvedQty: e.target.value } })} />
                          ) : <span className="tabular-nums font-semibold text-[#363B43]">{item.approvedQty ? Number(item.approvedQty) : '—'}</span>}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {editable ? (
                            <Input className="h-8 w-28 ml-auto text-right" type="number" min="0" step="0.01" value={ov.approvedUnitPrice} onChange={(e) => setOverrides({ ...overrides, [item.id]: { ...ov, approvedUnitPrice: e.target.value } })} />
                          ) : <span className="tabular-nums">{item.approvedUnitPrice ? formatINR(item.approvedUnitPrice) : '—'}</span>}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[#62666D]">{Number(item.orderedQty)} / {Number(item.receivedQty)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {hasAdminAction && (
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#363B43]">Central Admin Review Actions</h3>
                {pr.labBudgets?.[0] && (
                  <span className="text-xs rounded-full bg-[#F4DCCB] px-3 py-1 font-medium text-[#363B43] border border-[#E6B898]">
                    Available Lab Budget: {formatINR(pr.labBudgets[0].summary.availableAmount)}
                  </span>
                )}
              </div>
              {pr.status === 'UNDER_REVIEW' && (
                <>
                  <Textarea placeholder="Admin approval comments / clarification notes..." value={comments} onChange={(e) => setComments(e.target.value)} />
                  <Input placeholder="Mandatory rejection reason (if rejecting)" value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} />
                  {pr.labBudgets?.length > 0 && pr.requestType !== 'REPAIR' && (
                    <div><Label>Budget to Reserve</Label><Select value={budgetId || pr.budgetId || pr.labBudgets[0].id} onChange={(e) => setBudgetId(e.target.value)}>{pr.labBudgets.map((b: { id: string; code: string; summary: { availableAmount: string } }) => <option key={b.id} value={b.id}>{b.code} — Avail: {formatINR(b.summary.availableAmount)}</option>)}</Select></div>
                  )}
                </>
              )}
              <div className="flex flex-wrap gap-2">
                {pr.status === 'SUBMITTED' && <Button onClick={() => reviewMut.mutate('START_REVIEW')}>Start Review</Button>}
                {pr.status === 'UNDER_REVIEW' && (
                  <>
                    <Button variant="success" onClick={() => reviewMut.mutate('APPROVE')}><CheckCircle2 className="h-4 w-4" />{pr.requestType === 'REPAIR' ? 'Approve Repair' : 'Approve Fully'}</Button>
                    {pr.requestType !== 'REPAIR' && <Button variant="outline" onClick={() => reviewMut.mutate('PARTIALLY_APPROVE')}>Partially Approve</Button>}
                    <Button variant="outline" onClick={() => reviewMut.mutate('REQUEST_CLARIFICATION')}>Request Clarification</Button>
                    <Button variant="danger" onClick={() => reviewMut.mutate('REJECT')}>Reject</Button>
                  </>
                )}
                {pr.status === 'APPROVED' && pr.requestType === 'REPAIR' && (
                  <Button onClick={() => reviewMut.mutate('START_REPAIR')}><Wrench className="h-4 w-4" />Mark Under Repair</Button>
                )}
                {pr.status === 'UNDER_REPAIR' && (
                  <Button variant="success" onClick={() => reviewMut.mutate('COMPLETE_REPAIR')}>Mark Repair Completed</Button>
                )}
                {(pr.status === 'APPROVED' || pr.status === 'PARTIALLY_APPROVED') && pr.requestType !== 'REPAIR' && (
                  <Button onClick={() => setPoModal(true)}><ShoppingCart className="h-4 w-4" />Create Purchase Order</Button>
                )}
              </div>
            </Card>
          )}

          {canResubmit && pr.status === 'CLARIFICATION_REQUIRED' && (
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#363B43]">Provide Clarification &amp; Resubmit</h3>
              <Textarea placeholder="Respond to the Central Admin clarification request..." value={comments} onChange={(e) => setComments(e.target.value)} />
              <div className="flex justify-end">
                <Button onClick={() => resubmitMut.mutate()} disabled={resubmitMut.isPending}>
                  {resubmitMut.isPending ? 'Resubmitting...' : 'Resubmit Request'}
                </Button>
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-[#363B43] mb-4">Request Timeline</h3>
            <ol className="relative border-l border-[#C8C4BE] ml-2 space-y-4">
              {pr.statusHistory.map((h: { id: string; newStatus: string; createdAt: string; comments?: string; performedBy: { fullName: string } }) => (
                <li key={h.id} className="ml-4">
                  <span className="absolute -left-1.5 mt-1 h-3 w-3 rounded-full border-2 border-white bg-[#E6A375]" />
                  <StatusBadge status={h.newStatus} />
                  <p className="mt-1 text-xs text-[#62666D]">{h.comments || 'Status updated.'}</p>
                  <p className="mt-0.5 text-[11px] text-[#777D85]">{h.performedBy.fullName} · {formatDateTime(h.createdAt)}</p>
                </li>
              ))}
            </ol>
          </Card>

          {pr.previousRequests?.length > 0 && (
            <Card className="p-5">
              <h3 className="text-sm font-semibold text-[#363B43] mb-3">Previous Lab Requests</h3>
              <ul className="space-y-2 text-xs">
                {pr.previousRequests.map((prev: { id: string; requestNumber: string; status: string; totalEstimatedAmount: string }) => (
                  <li key={prev.id} className="flex items-center justify-between">
                    <Link to={`/requests/${prev.id}`} className="font-medium text-[#363B43] underline decoration-[#E6A375] underline-offset-2 tabular-nums">{prev.requestNumber}</Link>
                    <StatusBadge status={prev.status} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      {isAdmin && (
        <Modal open={poModal} onClose={() => setPoModal(false)} title={`Create Purchase Order — ${pr.requestNumber}`}>
          <form onSubmit={(e) => { e.preventDefault(); createPoMut.mutate(); }} className="space-y-4">
            <div>
              <Label>Select Vendor</Label>
              <Select required value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
                <option value="">Select vendor...</option>
                {(vendors ?? []).map((v: { id: string; companyName: string }) => <option key={v.id} value={v.id}>{v.companyName}</option>)}
              </Select>
            </div>
            <p className="text-xs text-[#62666D]">Uses approved quantities &amp; prices from this request and commits the corresponding laboratory budget immediately on issuance.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setPoModal(false)}>Cancel</Button>
              <Button type="submit" disabled={createPoMut.isPending}>{createPoMut.isPending ? 'Creating...' : 'Create & Issue PO'}</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function ApprovalQueuePage() {
  const qc = useQueryClient();
  const [rejectTarget, setRejectTarget] = useState<{ id: string; name: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['review-queue'],
    queryFn: async () => (await api.get('/requests/review-queue')).data.data,
  });
  const { data: catRequests } = useQuery({
    queryKey: ['category-requests-admin'],
    queryFn: async () =>
      (await api.get('/categories/requests', { params: { status: 'PENDING' } })).data.data as Array<{
        id: string;
        code: string;
        name: string;
        description?: string | null;
        laboratory?: { shortName: string; code: string };
        requestedBy?: { fullName: string };
      }>,
  });

  const reviewCatMut = useMutation({
    mutationFn: ({ id, action, rejectionReason }: { id: string; action: 'APPROVE' | 'REJECT'; rejectionReason?: string }) =>
      api.post(`/categories/${id}/review`, { action, rejectionReason }),
    onSuccess: (_res, vars) => {
      toast.success(vars.action === 'APPROVE' ? 'Category approved and enabled for the laboratory.' : 'Category request rejected.');
      setRejectTarget(null);
      setRejectReason('');
      qc.invalidateQueries({ queryKey: ['category-requests-admin'] });
      qc.invalidateQueries({ queryKey: ['categories-list'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Admin Review Queue" subtitle="Submitted material requests and pending laboratory category approvals." />

      {(catRequests?.length ?? 0) > 0 && (
        <Card>
          <div className="flex items-center justify-between border-b border-[#C8C4BE] px-4 py-3">
            <h2 className="font-display text-sm font-semibold text-[#363B43]">Pending Category Approvals</h2>
            <span className="rounded-[6px] bg-[#F4DCCB] border border-[#E6B898] px-2 py-0.5 text-[11px] font-semibold text-[#363B43]">
              {catRequests!.length} pending
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Laboratory</th>
                  <th className="px-4 py-2.5">Requested By</th>
                  <th className="px-4 py-2.5">Description</th>
                  <th className="px-4 py-2.5 text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {catRequests!.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[#363B43]">{c.name}</div>
                      <div className="text-[11px] text-[#62666D] tabular-nums">{c.code}</div>
                    </td>
                    <td className="px-4 py-2.5">{c.laboratory?.shortName || '—'}</td>
                    <td className="px-4 py-2.5">{c.requestedBy?.fullName || '—'}</td>
                    <td className="px-4 py-2.5 text-[#62666D] max-w-xs truncate">{c.description || '—'}</td>
                    <td className="px-4 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="success"
                        disabled={reviewCatMut.isPending}
                        onClick={() => reviewCatMut.mutate({ id: c.id, action: 'APPROVE' })}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={reviewCatMut.isPending}
                        onClick={() => { setRejectTarget({ id: c.id, name: c.name }); setRejectReason(''); }}
                      >
                        Reject
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : data.length === 0 ? (
          <EmptyState title="Review queue is empty" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr><th className="px-4 py-2.5">Request #</th><th className="px-4 py-2.5">Lab</th><th className="px-4 py-2.5">Priority</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5 text-right">Est. Amount</th><th className="px-4 py-2.5 text-right">Review</th></tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.map((r: { id: string; requestNumber: string; title: string; priority: string; status: string; totalEstimatedAmount: string; laboratory: { shortName: string } }) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5"><div className="font-medium tabular-nums">{r.requestNumber}</div><div className="text-[11px] text-[#62666D]">{r.title}</div></td>
                    <td className="px-4 py-2.5">{r.laboratory.shortName}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={r.priority} /></td>
                    <td className="px-4 py-2.5"><StatusBadge status={r.status} /></td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-medium">{formatINR(r.totalEstimatedAmount)}</td>
                    <td className="px-4 py-2.5 text-right"><Link to={`/requests/${r.id}`}><Button size="sm">Review</Button></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject Category — ${rejectTarget?.name ?? ''}`}
        description="A rejection reason is required and will be shown to the requesting laboratory."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!rejectTarget) return;
            reviewCatMut.mutate({ id: rejectTarget.id, action: 'REJECT', rejectionReason: rejectReason });
          }}
          className="space-y-4"
        >
          <div>
            <Label>Rejection Reason</Label>
            <Textarea required minLength={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Explain why this category request was rejected..." />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button variant="danger" type="submit" disabled={reviewCatMut.isPending}>
              {reviewCatMut.isPending ? 'Rejecting...' : 'Confirm Reject'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
