import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Printer, PackageCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '@/api/client';
import { useAuth } from '@/contexts/AuthContext';
import { can } from '@/lib/permissions';
import { Button, Card, Input, Label, Modal } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader, StatusBadge, TableSkeleton } from '@/components/shared';
import { formatDate, formatINR } from '@/lib/utils';

export function VendorsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ companyName: '', contactPerson: '', email: '', phone: '', address: '', gstin: '', paymentTerms: 'Net 30 days' });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['vendors'],
    queryFn: async () => (await api.get('/vendors', { params: { limit: 100 } })).data,
  });

  const createMut = useMutation({
    mutationFn: () => api.post('/vendors', form),
    onSuccess: () => { toast.success('Vendor added.'); setOpen(false); qc.invalidateQueries({ queryKey: ['vendors'] }); },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Vendor Directory" subtitle="Supplier registry, GSTIN details, ratings, and order history." actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add Vendor</Button>} />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr><th className="px-4 py-2.5">Code / Company</th><th className="px-4 py-2.5">Contact</th><th className="px-4 py-2.5">GSTIN</th><th className="px-4 py-2.5 text-right">Rating</th><th className="px-4 py-2.5 text-right">Orders</th></tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.data.map((v: { id: string; vendorCode: string; companyName: string; contactPerson: string; email: string; gstin?: string; rating: string; _count: { purchaseOrders: number } }) => (
                  <tr key={v.id}>
                    <td className="px-4 py-2.5"><div className="font-medium text-[#363B43]">{v.companyName}</div><div className="text-[11px] text-[#62666D] tabular-nums">{v.vendorCode}</div></td>
                    <td className="px-4 py-2.5">{v.contactPerson}<div className="text-[11px] text-[#62666D]">{v.email}</div></td>
                    <td className="px-4 py-2.5 tabular-nums">{v.gstin || '—'}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{Number(v.rating).toFixed(1)} / 5</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{v._count.purchaseOrders}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={open} onClose={() => setOpen(false)} title="Add Vendor">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="space-y-3">
          <div><Label>Company Name</Label><Input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Contact Person</Label><Input required value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} /></div>
            <div><Label>Phone</Label><Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Email</Label><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><Label>GSTIN</Label><Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></div>
          </div>
          <div><Label>Address</Label><Input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <div className="flex justify-end gap-2 pt-2"><Button variant="outline" type="button" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Save Vendor</Button></div>
        </form>
      </Modal>
    </div>
  );
}

export function PurchaseOrdersPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const isAdmin = can(user, 'reports:all');
  const canConfirmDelivery = can(user, 'po:confirm_delivery');
  const [receivePo, setReceivePo] = useState<{ id: string; poNumber: string; items: Array<{ id: string; itemName: string; outstandingQty: string }> } | null>(null);
  const [acceptedMap, setAcceptedMap] = useState<Record<string, string>>({});
  const [challan, setChallan] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['purchase-orders'],
    queryFn: async () => (await api.get('/purchase-orders', { params: { limit: 100 } })).data,
  });

  const receiveMut = useMutation({
    mutationFn: () =>
      api.post(
        '/goods-receipts',
        {
          purchaseOrderId: receivePo!.id,
          deliveryChallan: challan || undefined,
          items: receivePo!.items
            .filter((i) => Number(acceptedMap[i.id] ?? i.outstandingQty) > 0)
            .map((i) => {
              const qty = Number(acceptedMap[i.id] ?? i.outstandingQty);
              return { purchaseOrderItemId: i.id, receivedQty: qty, acceptedQty: qty, rejectedQty: 0 };
            }),
        },
        { headers: { 'Idempotency-Key': `grn-${receivePo!.id}-${Date.now()}` } },
      ),
    onSuccess: () => {
      toast.success('Delivery confirmed. Laboratory inventory updated automatically!');
      setReceivePo(null);
      setChallan('');
      qc.invalidateQueries({ queryKey: ['purchase-orders'] });
      qc.invalidateQueries({ queryKey: ['goods-receipts'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Purchase Orders"
        subtitle="Track vendor orders and confirm physical material deliveries to update inventory."
        actions={<Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" />Print View</Button>}
      />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : data.data.length === 0 ? (
          <EmptyState title="No purchase orders yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr>
                  <th className="px-4 py-2.5">PO Number</th>
                  <th className="px-4 py-2.5">Vendor</th>
                  <th className="px-4 py-2.5">Status</th>
                  {isAdmin && <th className="px-4 py-2.5 text-right">Total (INR)</th>}
                  <th className="px-4 py-2.5">Issued</th>
                  {canConfirmDelivery && <th className="px-4 py-2.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.data.map((po: { id: string; poNumber: string; status: string; totalAmount: string; issuedAt?: string; vendor: { companyName: string }; items: Array<{ id: string; itemName: string; outstandingQty: string }> }) => (
                  <tr key={po.id} className="hover:bg-[#E7E1D9]">
                    <td className="px-4 py-2.5 font-medium tabular-nums">{po.poNumber}</td>
                    <td className="px-4 py-2.5">{po.vendor.companyName}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={po.status} /></td>
                    {isAdmin && <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{formatINR(po.totalAmount)}</td>}
                    <td className="px-4 py-2.5 text-[#62666D]">{formatDate(po.issuedAt)}</td>
                    {canConfirmDelivery && (
                      <td className="px-4 py-2.5 text-right">
                        {['ISSUED', 'PARTIALLY_RECEIVED'].includes(po.status) && (
                          <Button size="sm" onClick={() => { setReceivePo(po); setAcceptedMap({}); }}>
                            <PackageCheck className="h-3.5 w-3.5" />Confirm Delivery
                          </Button>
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
      {canConfirmDelivery && (
        <Modal open={Boolean(receivePo)} onClose={() => setReceivePo(null)} title={`Confirm Physical Receipt — ${receivePo?.poNumber ?? ''}`} description="Inventory increases ONLY for accepted quantities confirmed here.">
          <form onSubmit={(e) => { e.preventDefault(); receiveMut.mutate(); }} className="space-y-4">
            <div><Label>Delivery Challan / Reference</Label><Input value={challan} onChange={(e) => setChallan(e.target.value)} placeholder="e.g., DC-2026-884" /></div>
            {receivePo?.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-[#C8C4BE] p-3 text-xs">
                <div><div className="font-medium text-[#363B43]">{item.itemName}</div><div className="text-[#62666D]">Outstanding: {Number(item.outstandingQty)}</div></div>
                <Input type="number" min="0" max={Number(item.outstandingQty)} step="1" className="w-24 text-right" value={acceptedMap[item.id] ?? String(Number(item.outstandingQty))} onChange={(e) => setAcceptedMap({ ...acceptedMap, [item.id]: e.target.value })} />
              </div>
            ))}
            <div className="flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setReceivePo(null)}>Cancel</Button>
              <Button type="submit" disabled={receiveMut.isPending}>{receiveMut.isPending ? 'Updating...' : 'Confirm & Update Inventory'}</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function GoodsReceiptsPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['goods-receipts'],
    queryFn: async () => (await api.get('/goods-receipts')).data.data,
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Goods Receipts (GRN)" subtitle="Physical receipt confirmations with idempotent atomic inventory updates." />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : data.length === 0 ? (
          <EmptyState title="No goods receipts logged yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr><th className="px-4 py-2.5">GRN #</th><th className="px-4 py-2.5">PO #</th><th className="px-4 py-2.5">Vendor</th><th className="px-4 py-2.5">Confirmed By</th><th className="px-4 py-2.5">Date</th><th className="px-4 py-2.5">Accepted Items</th></tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.map((g: { id: string; grnNumber: string; receivedDate: string; purchaseOrder: { poNumber: string; vendor: { companyName: string } }; receivedBy: { fullName: string }; items: Array<{ acceptedQty: string; purchaseOrderItem: { itemName: string } }> }) => (
                  <tr key={g.id}>
                    <td className="px-4 py-2.5 font-medium tabular-nums">{g.grnNumber}</td>
                    <td className="px-4 py-2.5 tabular-nums">{g.purchaseOrder.poNumber}</td>
                    <td className="px-4 py-2.5">{g.purchaseOrder.vendor.companyName}</td>
                    <td className="px-4 py-2.5">{g.receivedBy.fullName}</td>
                    <td className="px-4 py-2.5">{formatDate(g.receivedDate)}</td>
                    <td className="px-4 py-2.5">{g.items.map((i) => `${i.purchaseOrderItem.itemName} (+${Number(i.acceptedQty)})`).join(', ')}</td>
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
