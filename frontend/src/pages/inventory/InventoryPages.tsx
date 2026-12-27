import React, { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, QrCode, Search, SlidersHorizontal, ArrowLeftRight, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';
import { api, getApiErrorMessage } from '@/api/client';
import { Button, Card, Input, Label, Modal, Select } from '@/components/ui';
import {
  EmptyState,
  ErrorState,
  PageHeader,
  PaginationControls,
  StatusBadge,
  TableSkeleton,
} from '@/components/shared';
import { useAuth } from '@/contexts/AuthContext';
import { can } from '@/lib/permissions';
import { formatDate, formatDateTime, formatINR, humanizeEnum } from '@/lib/utils';

export function EquipmentListPage() {
  const { user } = useAuth();
  const isAdmin = can(user, 'inventory:view_all');
  const canManage = can(user, 'inventory:manage_own');
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [laboratoryId, setLaboratoryId] = useState(() => (isAdmin ? searchParams.get('laboratoryId') || '' : ''));
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<{ id: string; name: string; availableQty: string } | null>(null);
  const [delta, setDelta] = useState('1');
  const [reason, setReason] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [catReqOpen, setCatReqOpen] = useState(false);
  const [catReqForm, setCatReqForm] = useState({ code: '', name: '', description: '' });
  const [addForm, setAddForm] = useState({
    laboratoryId: '',
    categoryId: '',
    sku: '',
    name: '',
    trackingMode: 'INDIVIDUAL',
    quantity: '1',
    unitPrice: '0',
    minStockThreshold: '2',
    storageLocation: '',
  });

  const { data: labs } = useQuery({
    queryKey: ['labs-list'],
    queryFn: async () => (await api.get('/laboratories')).data.data as Array<{ id: string; code: string; name: string }>,
    enabled: isAdmin,
  });
  const { data: categories } = useQuery({
    queryKey: ['categories-list', user?.laboratoryId],
    queryFn: async () => (await api.get('/categories')).data.data as Array<{ id: string; code: string; name: string }>,
    enabled: canManage,
  });
  const { data: myCategoryRequests } = useQuery({
    queryKey: ['category-requests', user?.laboratoryId],
    queryFn: async () =>
      (await api.get('/categories/requests')).data.data as Array<{
        id: string;
        code: string;
        name: string;
        approvalStatus: string;
        rejectionReason?: string | null;
      }>,
    enabled: canManage,
  });

  const requestCatMut = useMutation({
    mutationFn: () =>
      api.post('/categories/request', {
        code: catReqForm.code,
        name: catReqForm.name,
        description: catReqForm.description || undefined,
      }),
    onSuccess: () => {
      toast.success('Category request submitted for Central Admin approval.');
      setCatReqOpen(false);
      setCatReqForm({ code: '', name: '', description: '' });
      qc.invalidateQueries({ queryKey: ['category-requests'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const addEquipMut = useMutation({
    mutationFn: async () => {
      const catItem = await api.post('/equipment-catalog', {
        sku: addForm.sku,
        name: addForm.name,
        categoryId: addForm.categoryId,
        trackingMode: addForm.trackingMode,
        referencePrice: Number(addForm.unitPrice),
        defaultMinThreshold: Number(addForm.minStockThreshold),
      });
      await api.post('/inventory', {
        equipmentId: catItem.data.data.id,
        quantity: Number(addForm.quantity),
        unitPrice: Number(addForm.unitPrice),
        minStockThreshold: Number(addForm.minStockThreshold),
        storageLocation: addForm.storageLocation || undefined,
      });
    },
    onSuccess: () => {
      toast.success('Equipment registered and stock added.');
      setAddOpen(false);
      setAddForm({ laboratoryId: '', categoryId: '', sku: '', name: '', trackingMode: 'INDIVIDUAL', quantity: '1', unitPrice: '0', minStockThreshold: '2', storageLocation: '' });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['assets'] });
      qc.invalidateQueries({ queryKey: ['consumables'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['inventory', page, search, laboratoryId, lowStockOnly],
    queryFn: async () =>
      (
        await api.get('/inventory', {
          params: {
            page,
            limit: 20,
            search: search || undefined,
            laboratoryId: laboratoryId || undefined,
            lowStockOnly: lowStockOnly ? 'true' : undefined,
          },
        })
      ).data,
  });

  const adjustMut = useMutation({
    mutationFn: async () =>
      api.post(`/inventory/${adjustTarget!.id}/adjust`, {
        delta: Number(delta),
        reason,
        conditionBucket: 'availableQty',
      }),
    onSuccess: () => {
      toast.success('Stock adjusted and logged in stock movements.');
      setAdjustTarget(null);
      setReason('');
      qc.invalidateQueries({ queryKey: ['inventory'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const handleExport = async () => {
    try {
      const res = await api.get('/inventory/export', {
        params: { laboratoryId: laboratoryId || undefined },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'labsphere-inventory.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={isAdmin ? 'All Laboratory Inventory' : 'My Laboratory Inventory'}
        subtitle={
          isAdmin
            ? 'Read-only monitoring of stock quantities and conditions across all laboratories.'
            : 'Manage materials, quantities, and stock adjustments for your assigned laboratory.'
        }
        actions={
          <>
            {canManage && (
              <Button onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" />
                Add Material
              </Button>
            )}
            <Button variant="outline" onClick={handleExport}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </>
        }
      />

      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-[#777D85]" />
            <Input
              className="pl-8"
              placeholder="Search equipment name, SKU, manufacturer..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          {isAdmin && (
            <Select value={laboratoryId} onChange={(e) => { setLaboratoryId(e.target.value); setPage(1); }}>
              <option value="">All Laboratories</option>
              {(labs ?? []).map((l) => (
                <option key={l.id} value={l.id}>{l.code} — {l.name}</option>
              ))}
            </Select>
          )}
          <label className="flex items-center gap-2 text-xs font-medium text-[#363B43] cursor-pointer">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => { setLowStockOnly(e.target.checked); setPage(1); }}
              className="rounded border-[#C8C4BE] text-[#363B43]"
            />
            Low-stock alerts only
          </label>
        </div>
      </Card>

      <Card>
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} />
        ) : (data?.data?.length ?? 0) === 0 ? (
          <EmptyState
            title="No inventory items found"
            action={canManage ? <Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" />Add Material</Button> : undefined}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">SKU / Item</th>
                    <th className="px-4 py-2.5 font-medium">Laboratory</th>
                    <th className="px-4 py-2.5 font-medium">Mode</th>
                    <th className="px-4 py-2.5 font-medium text-right">Avail</th>
                    <th className="px-4 py-2.5 font-medium text-right">In Use</th>
                    <th className="px-4 py-2.5 font-medium text-right">Dmg/Rep</th>
                    <th className="px-4 py-2.5 font-medium text-right">Missing</th>
                    <th className="px-4 py-2.5 font-medium text-right">Physical</th>
                    <th className="px-4 py-2.5 font-medium text-right">Active</th>
                    {canManage && <th className="px-4 py-2.5 font-medium text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E1D9]">
                  {data.data.map((row: {
                    id: string;
                    availableQty: string;
                    inUseQty: string;
                    damagedQty: string;
                    underRepairQty: string;
                    missingQty: string;
                    physicalQty: string;
                    accountedActiveQty: string;
                    isLowStock: boolean;
                    laboratory: { code: string; name: string };
                    equipment: { sku: string; name: string; trackingMode: string };
                  }) => (
                    <tr key={row.id} className="hover:bg-[#E7E1D9]">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[#363B43]">{row.equipment.name}</div>
                        <div className="text-[11px] text-[#62666D] tabular-nums">{row.equipment.sku}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium">{row.laboratory.code}</div>
                        <div className="text-[11px] text-[#62666D] truncate max-w-[160px]">{row.laboratory.name}</div>
                      </td>
                      <td className="px-4 py-2.5"><StatusBadge status={row.equipment.trackingMode} /></td>
                      <td className={`px-4 py-2.5 text-right tabular-nums font-semibold ${row.isLowStock ? 'text-[#A74444]' : 'text-[#3F7652]'}`}>
                        {Number(row.availableQty)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{Number(row.inUseQty)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[#93601D]">
                        {Number(row.damagedQty) + Number(row.underRepairQty)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[#A74444]">{Number(row.missingQty)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{Number(row.physicalQty)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-medium">{Number(row.accountedActiveQty)}</td>
                      {canManage && (
                        <td className="px-4 py-2.5 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setAdjustTarget({
                                id: row.id,
                                name: row.equipment.name,
                                availableQty: row.availableQty,
                              })
                            }
                          >
                            <SlidersHorizontal className="h-3 w-3" />
                            Adjust
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationControls
              page={data.meta.page}
              totalPages={data.meta.totalPages}
              total={data.meta.total}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>

      {canManage && (
        <Modal
          open={addOpen}
          onClose={() => setAddOpen(false)}
          title="Add Material & Opening Stock"
          description={`Adds stock directly to ${user?.laboratory?.name || 'your laboratory'}.`}
        >
          <form onSubmit={(e) => { e.preventDefault(); addEquipMut.mutate(); }} className="space-y-3">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <Label className="mb-0">Category</Label>
                <button
                  type="button"
                  onClick={() => setCatReqOpen(true)}
                  className="text-[11px] font-medium text-[#C77B4D] hover:text-[#363B43] hover:underline"
                >
                  + Request New Category
                </button>
              </div>
              <Select required value={addForm.categoryId} onChange={(e) => setAddForm({ ...addForm, categoryId: e.target.value })}>
                <option value="">Select category...</option>
                {(categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              {(myCategoryRequests ?? []).filter((r) => r.approvalStatus === 'PENDING' || r.approvalStatus === 'REJECTED').length > 0 && (
                <div className="mt-2 space-y-1">
                  {(myCategoryRequests ?? [])
                    .filter((r) => r.approvalStatus === 'PENDING' || r.approvalStatus === 'REJECTED')
                    .map((r) => (
                      <div key={r.id} className="flex items-center justify-between rounded-[7px] border border-[#C8C4BE] bg-[#F8F4EF] px-2.5 py-1 text-[11px]">
                        <span className="text-[#363B43] font-medium truncate">
                          {r.name} <span className="text-[#777D85]">({r.code})</span>
                          {r.rejectionReason ? ` — ${r.rejectionReason}` : ''}
                        </span>
                        <StatusBadge status={r.approvalStatus} />
                      </div>
                    ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div><Label>SKU</Label><Input required value={addForm.sku} onChange={(e) => setAddForm({ ...addForm, sku: e.target.value })} placeholder="e.g., LAB-PC-01" /></div>
              <div className="col-span-2"><Label>Material Name</Label><Input required value={addForm.name} onChange={(e) => setAddForm({ ...addForm, name: e.target.value })} placeholder="e.g., Desktop Computer i7" /></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>Tracking Mode</Label>
                <Select value={addForm.trackingMode} onChange={(e) => setAddForm({ ...addForm, trackingMode: e.target.value })}>
                  <option value="INDIVIDUAL">Individual Asset</option>
                  <option value="CONSUMABLE">Consumable Batch</option>
                </Select>
              </div>
              <div><Label>Opening Qty</Label><Input type="number" min="1" required value={addForm.quantity} onChange={(e) => setAddForm({ ...addForm, quantity: e.target.value })} /></div>
              <div><Label>Unit Price (INR)</Label><Input type="number" min="0" step="0.01" required value={addForm.unitPrice} onChange={(e) => setAddForm({ ...addForm, unitPrice: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Min Stock Alert</Label><Input type="number" min="0" value={addForm.minStockThreshold} onChange={(e) => setAddForm({ ...addForm, minStockThreshold: e.target.value })} /></div>
              <div><Label>Storage Location</Label><Input value={addForm.storageLocation} onChange={(e) => setAddForm({ ...addForm, storageLocation: e.target.value })} placeholder="e.g., Rack 1, Bay A" /></div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" type="button" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={addEquipMut.isPending}>{addEquipMut.isPending ? 'Saving...' : 'Add Material'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {canManage && (
        <Modal
          open={catReqOpen}
          onClose={() => setCatReqOpen(false)}
          title="Request New Material Category"
          description={`Submitted to Central Admin for approval. Once approved, it will appear only in ${user?.laboratory?.name || 'your laboratory'}.`}
        >
          <form onSubmit={(e) => { e.preventDefault(); requestCatMut.mutate(); }} className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>Code</Label>
                <Input
                  required
                  minLength={2}
                  maxLength={40}
                  value={catReqForm.code}
                  onChange={(e) => setCatReqForm({ ...catReqForm, code: e.target.value.toUpperCase() })}
                  placeholder="e.g., ORG_SOLV"
                />
              </div>
              <div className="col-span-2">
                <Label>Category Name</Label>
                <Input
                  required
                  minLength={2}
                  maxLength={120}
                  value={catReqForm.name}
                  onChange={(e) => setCatReqForm({ ...catReqForm, name: e.target.value })}
                  placeholder="e.g., Organic Solvents"
                />
              </div>
            </div>
            <div>
              <Label>Description (optional)</Label>
              <Input
                value={catReqForm.description}
                onChange={(e) => setCatReqForm({ ...catReqForm, description: e.target.value })}
                placeholder="Brief reason or material types covered..."
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" type="button" onClick={() => setCatReqOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={requestCatMut.isPending}>
                {requestCatMut.isPending ? 'Submitting...' : 'Submit for Approval'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {canManage && (
        <Modal
          open={Boolean(adjustTarget)}
          onClose={() => setAdjustTarget(null)}
          title={`Adjust Stock — ${adjustTarget?.name ?? ''}`}
          description={`Current available balance: ${Number(adjustTarget?.availableQty ?? 0)}. Every adjustment requires a mandatory audit reason.`}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              adjustMut.mutate();
            }}
            className="space-y-4"
          >
            <div>
              <Label htmlFor="delta">Quantity Delta (use negative to deduct)</Label>
              <Input id="delta" type="number" step="0.001" required value={delta} onChange={(e) => setDelta(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="reason">Mandatory Reason</Label>
              <Input id="reason" required minLength={5} placeholder="e.g., Verified during semester physical stock audit" value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setAdjustTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={adjustMut.isPending}>{adjustMut.isPending ? 'Saving...' : 'Apply Adjustment'}</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function AssetsQrPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [condition, setCondition] = useState('');
  const [qrAsset, setQrAsset] = useState<{ assetTag: string; qrToken: string; name: string } | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['assets', page, search, condition],
    queryFn: async () =>
      (
        await api.get('/assets', {
          params: { page, limit: 20, search: search || undefined, condition: condition || undefined },
        })
      ).data,
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Individual Assets & QR Codes" subtitle="Serialized equipment tracking with authorized QR code identification." />
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <Input placeholder="Search asset tag, serial number, item..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <Select value={condition} onChange={(e) => { setCondition(e.target.value); setPage(1); }}>
            <option value="">All Conditions</option>
            {['AVAILABLE', 'IN_USE', 'DAMAGED', 'UNDER_REPAIR', 'MISSING', 'RETIRED', 'DISPOSED'].map((c) => (
              <option key={c} value={c}>{humanizeEnum(c)}</option>
            ))}
          </Select>
        </div>
      </Card>
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Asset Tag</th>
                    <th className="px-4 py-2.5 font-medium">Equipment</th>
                    <th className="px-4 py-2.5 font-medium">Lab</th>
                    <th className="px-4 py-2.5 font-medium">Condition</th>
                    <th className="px-4 py-2.5 font-medium">Warranty Expiry</th>
                    <th className="px-4 py-2.5 font-medium text-right">Purchase Price</th>
                    <th className="px-4 py-2.5 font-medium text-right">QR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E1D9]">
                  {data.data.map((a: { id: string; assetTag: string; serialNumber?: string; qrToken: string; condition: string; warrantyExpiry?: string; purchasePrice: string; laboratory: { code: string }; equipment: { name: string } }) => (
                    <tr key={a.id} className="hover:bg-[#E7E1D9]">
                      <td className="px-4 py-2.5 font-medium tabular-nums">
                        {a.assetTag}
                        <div className="text-[11px] text-[#777D85]">{a.serialNumber || '—'}</div>
                      </td>
                      <td className="px-4 py-2.5">{a.equipment.name}</td>
                      <td className="px-4 py-2.5">{a.laboratory.code}</td>
                      <td className="px-4 py-2.5"><StatusBadge status={a.condition} /></td>
                      <td className="px-4 py-2.5 text-[#62666D]">{formatDate(a.warrantyExpiry)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(a.purchasePrice)}</td>
                      <td className="px-4 py-2.5 text-right">
                        <Button variant="outline" size="sm" onClick={() => setQrAsset({ assetTag: a.assetTag, qrToken: a.qrToken, name: a.equipment.name })}>
                          <QrCode className="h-3.5 w-3.5" />QR
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationControls page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} onPageChange={setPage} />
          </>
        )}
      </Card>
      <Modal open={Boolean(qrAsset)} onClose={() => setQrAsset(null)} title={`Asset QR — ${qrAsset?.assetTag ?? ''}`} description="Scanning opens the authenticated asset record. No sensitive data is encoded inside the QR token.">
        {qrAsset && (
          <div className="flex flex-col items-center gap-4 py-4">
            <div className="rounded-lg border border-[#C8C4BE] bg-white p-4">
              <QRCodeSVG value={`${window.location.origin}/inventory/qr/${qrAsset.qrToken}`} size={200} />
            </div>
            <div className="text-center">
              <div className="text-sm font-semibold text-[#363B43]">{qrAsset.name}</div>
              <div className="text-xs text-[#62666D] tabular-nums">{qrAsset.assetTag}</div>
            </div>
            <Button variant="outline" onClick={() => window.print()}>Print Label</Button>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function QrAssetDetailPage() {
  const { token } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ['asset-qr', token],
    queryFn: async () => (await api.get(`/assets/qr/${token}`)).data.data,
    enabled: Boolean(token),
  });
  if (isLoading) return <TableSkeleton rows={4} />;
  if (error || !data) return <ErrorState message={getApiErrorMessage(error)} />;
  return (
    <div className="space-y-5">
      <PageHeader title={`Asset ${data.assetTag}`} subtitle={`${data.equipment.name} — ${data.laboratory.name}`} />
      <Card className="p-5 grid gap-4 sm:grid-cols-3 text-sm">
        <div><span className="text-xs text-[#62666D] block">Condition</span><StatusBadge status={data.condition} /></div>
        <div><span className="text-xs text-[#62666D] block">Serial Number</span><span className="font-medium tabular-nums">{data.serialNumber || '—'}</span></div>
        <div><span className="text-xs text-[#62666D] block">Warranty Expiry</span><span className="font-medium">{formatDate(data.warrantyExpiry)}</span></div>
        <div><span className="text-xs text-[#62666D] block">Department</span><span className="font-medium">{data.laboratory.department.name}</span></div>
        <div><span className="text-xs text-[#62666D] block">Purchase Price</span><span className="font-medium tabular-nums">{formatINR(data.purchasePrice)}</span></div>
        <div><span className="text-xs text-[#62666D] block">Storage Location</span><span className="font-medium">{data.storageLocation || '—'}</span></div>
      </Card>
    </div>
  );
}

export function ConsumablesPage() {
  const { user } = useAuth();
  const canManage = can(user, 'inventory:manage_own');
  const qc = useQueryClient();
  const [target, setTarget] = useState<{ id: string; batchNumber: string; remaining: string } | null>(null);
  const [qty, setQty] = useState('1');
  const [reason, setReason] = useState('Lab practical session usage');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['consumables'],
    queryFn: async () => (await api.get('/consumables', { params: { limit: 100 } })).data,
  });

  const consumeMut = useMutation({
    mutationFn: async () => api.post(`/consumables/${target!.id}/consume`, { quantity: Number(qty), reason }),
    onSuccess: () => {
      toast.success('Consumption recorded.');
      setTarget(null);
      qc.invalidateQueries({ queryKey: ['consumables'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Consumables & Chemical Batches" subtitle="Batch-level expiry tracking, reorder alerts, and consumption logging." />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Batch</th>
                  <th className="px-4 py-2.5 font-medium">Item</th>
                  <th className="px-4 py-2.5 font-medium">Lab</th>
                  <th className="px-4 py-2.5 font-medium text-right">Received</th>
                  <th className="px-4 py-2.5 font-medium text-right">Consumed</th>
                  <th className="px-4 py-2.5 font-medium text-right">Remaining</th>
                  <th className="px-4 py-2.5 font-medium">Expiry</th>
                  {canManage && <th className="px-4 py-2.5 font-medium text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.data.map((b: { id: string; batchNumber: string; quantityReceived: string; quantityConsumed: string; quantityRemaining: string; reorderThreshold: string; expiryDate?: string; laboratory: { code: string }; equipment: { name: string; isChemical: boolean } }) => {
                  const low = Number(b.quantityRemaining) <= Number(b.reorderThreshold);
                  return (
                    <tr key={b.id} className="hover:bg-[#E7E1D9]">
                      <td className="px-4 py-2.5 font-medium tabular-nums">{b.batchNumber}</td>
                      <td className="px-4 py-2.5">
                        {b.equipment.name}
                        {b.equipment.isChemical && <span className="ml-1.5 rounded bg-[#F4E4CB] px-1.5 py-0.5 text-[10px] font-medium text-[#93601D] border border-[#DEC49A]">CHEM</span>}
                      </td>
                      <td className="px-4 py-2.5">{b.laboratory.code}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{Number(b.quantityReceived)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{Number(b.quantityConsumed)}</td>
                      <td className={`px-4 py-2.5 text-right tabular-nums font-semibold ${low ? 'text-[#A74444]' : 'text-[#3F7652]'}`}>{Number(b.quantityRemaining)}</td>
                      <td className="px-4 py-2.5 text-[#62666D]">{formatDate(b.expiryDate)}</td>
                      {canManage && (
                        <td className="px-4 py-2.5 text-right">
                          <Button variant="outline" size="sm" onClick={() => setTarget({ id: b.id, batchNumber: b.batchNumber, remaining: b.quantityRemaining })}>
                            Record Usage
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {canManage && (
        <Modal open={Boolean(target)} onClose={() => setTarget(null)} title={`Record Consumption — ${target?.batchNumber ?? ''}`} description={`Remaining: ${Number(target?.remaining ?? 0)}`}>
          <form onSubmit={(e) => { e.preventDefault(); consumeMut.mutate(); }} className="space-y-4">
            <div><Label>Quantity Consumed</Label><Input type="number" step="0.001" min="0.001" required value={qty} onChange={(e) => setQty(e.target.value)} /></div>
            <div><Label>Reason</Label><Input required value={reason} onChange={(e) => setReason(e.target.value)} /></div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={consumeMut.isPending}>Confirm</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function StockMovementsPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['stock-movements'],
    queryFn: async () => (await api.get('/stock-movements', { params: { limit: 100 } })).data,
  });
  return (
    <div className="space-y-5">
      <PageHeader title="Stock Movement Ledger" subtitle="Immutable history of receipts, adjustments, transfers, consumption, and condition changes." />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Timestamp</th>
                  <th className="px-4 py-2.5 font-medium">Lab</th>
                  <th className="px-4 py-2.5 font-medium">Equipment</th>
                  <th className="px-4 py-2.5 font-medium">Type</th>
                  <th className="px-4 py-2.5 font-medium text-right">Delta</th>
                  <th className="px-4 py-2.5 font-medium">Reason</th>
                  <th className="px-4 py-2.5 font-medium">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.data.map((m: { id: string; createdAt: string; movementType: string; quantityDelta: string; reason: string; laboratory: { code: string }; inventory: { equipment: { name: string } }; performedBy: { fullName: string } }) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 tabular-nums text-[#62666D]">{formatDateTime(m.createdAt)}</td>
                    <td className="px-4 py-2.5 font-medium">{m.laboratory.code}</td>
                    <td className="px-4 py-2.5">{m.inventory.equipment.name}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={m.movementType} /></td>
                    <td className={`px-4 py-2.5 text-right tabular-nums font-semibold ${Number(m.quantityDelta) >= 0 ? 'text-[#3F7652]' : 'text-[#A74444]'}`}>
                      {Number(m.quantityDelta) > 0 ? `+${Number(m.quantityDelta)}` : Number(m.quantityDelta)}
                    </td>
                    <td className="px-4 py-2.5 text-[#62666D] max-w-xs truncate">{m.reason}</td>
                    <td className="px-4 py-2.5">{m.performedBy.fullName}</td>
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

export function TransfersPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [srcLab, setSrcLab] = useState('');
  const [destLab, setDestLab] = useState('');
  const [eqId, setEqId] = useState('');
  const [qty, setQty] = useState('1');
  const [reason, setReason] = useState('');

  const { data: transfers, isLoading, error, refetch } = useQuery({
    queryKey: ['transfers'],
    queryFn: async () => (await api.get('/transfers')).data.data,
  });
  const { data: labs } = useQuery({
    queryKey: ['labs-list'],
    queryFn: async () => (await api.get('/laboratories')).data.data,
  });
  const { data: catalog } = useQuery({
    queryKey: ['catalog-mini'],
    queryFn: async () => (await api.get('/equipment-catalog', { params: { limit: 100 } })).data.data,
  });

  const createMut = useMutation({
    mutationFn: () =>
      api.post('/transfers', {
        sourceLaboratoryId: srcLab,
        destLaboratoryId: destLab,
        reason,
        items: [{ equipmentId: eqId, quantity: Number(qty) }],
      }),
    onSuccess: () => {
      toast.success('Transfer request created.');
      setOpen(false);
      qc.invalidateQueries({ queryKey: ['transfers'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const actionMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'complete' }) =>
      api.post(`/transfers/${id}/${action}`),
    onSuccess: () => {
      toast.success('Transfer updated.');
      qc.invalidateQueries({ queryKey: ['transfers'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inter-Laboratory Transfers"
        subtitle="Reallocate surplus equipment across laboratories before purchasing new stock."
        actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New Transfer</Button>}
      />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : transfers.length === 0 ? (
          <EmptyState title="No transfer requests yet" description="Use transfers to move surplus equipment between laboratories." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Transfer #</th>
                  <th className="px-4 py-2.5 font-medium">Route</th>
                  <th className="px-4 py-2.5 font-medium">Items</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {transfers.map((t: { id: string; transferNumber: string; status: string; sourceLab: { code: string }; destLab: { code: string }; items: Array<{ quantity: string; equipment: { name: string } }> }) => (
                  <tr key={t.id}>
                    <td className="px-4 py-2.5 font-medium tabular-nums">{t.transferNumber}</td>
                    <td className="px-4 py-2.5 inline-flex items-center gap-1.5">
                      {t.sourceLab.code} <ArrowLeftRight className="h-3 w-3 text-[#777D85]" /> {t.destLab.code}
                    </td>
                    <td className="px-4 py-2.5">{t.items.map((i) => `${i.equipment.name} (${Number(i.quantity)})`).join(', ')}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={t.status} /></td>
                    <td className="px-4 py-2.5 text-right space-x-1.5">
                      {t.status === 'REQUESTED' && (
                        <Button size="sm" variant="outline" onClick={() => actionMut.mutate({ id: t.id, action: 'approve' })}>Approve</Button>
                      )}
                      {t.status === 'APPROVED' && (
                        <Button size="sm" onClick={() => actionMut.mutate({ id: t.id, action: 'complete' })}>Complete Transfer</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={open} onClose={() => setOpen(false)} title="Create Inter-Lab Transfer">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="space-y-4">
          <div>
            <Label>Source Laboratory</Label>
            <Select required value={srcLab} onChange={(e) => setSrcLab(e.target.value)}>
              <option value="">Select source lab...</option>
              {(labs ?? []).map((l: { id: string; code: string; name: string }) => <option key={l.id} value={l.id}>{l.code} — {l.name}</option>)}
            </Select>
          </div>
          <div>
            <Label>Destination Laboratory</Label>
            <Select required value={destLab} onChange={(e) => setDestLab(e.target.value)}>
              <option value="">Select destination lab...</option>
              {(labs ?? []).map((l: { id: string; code: string; name: string }) => <option key={l.id} value={l.id}>{l.code} — {l.name}</option>)}
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <Label>Equipment</Label>
              <Select required value={eqId} onChange={(e) => setEqId(e.target.value)}>
                <option value="">Select item...</option>
                {(catalog ?? []).map((c: { id: string; name: string }) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <div><Label>Qty</Label><Input type="number" min="1" required value={qty} onChange={(e) => setQty(e.target.value)} /></div>
          </div>
          <div><Label>Reason</Label><Input required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={createMut.isPending}>Submit</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
