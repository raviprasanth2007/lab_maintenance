import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '@/api/client';
import { Button, Card, Input, Label, Modal, Select } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader, StatusBadge, TableSkeleton } from '@/components/shared';
import { formatDate, formatINR } from '@/lib/utils';

export function BudgetsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    code: '',
    financialYear: '2026-27',
    laboratoryId: '',
    name: '',
    allocatedAmount: '',
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['budgets'],
    queryFn: async () => (await api.get('/budgets')).data.data,
  });
  const { data: labs } = useQuery({
    queryKey: ['labs-list'],
    queryFn: async () => (await api.get('/laboratories')).data.data,
  });

  const createMut = useMutation({
    mutationFn: () =>
      api.post('/budgets', {
        code: form.code,
        financialYear: form.financialYear,
        laboratoryId: form.laboratoryId || null,
        name: form.name,
        allocatedAmount: Number(form.allocatedAmount),
      }),
    onSuccess: () => {
      toast.success('Budget allocated.');
      setOpen(false);
      setForm({ code: '', financialYear: '2026-27', laboratoryId: '', name: '', allocatedAmount: '' });
      qc.invalidateQueries({ queryKey: ['budgets'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Budget Allocations"
        subtitle="Decimal-safe institutional budget ledger. Available = Allocated − Reserved − Committed − Spent."
        actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Allocate Budget</Button>}
      />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : data.length === 0 ? (
          <EmptyState
            title="No budgets allocated yet"
            description="Create a budget allocation for each laboratory to start tracking reservations, commitments, and expenditure."
            action={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Allocate First Budget</Button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr>
                  <th className="px-4 py-2.5">Code / Name</th>
                  <th className="px-4 py-2.5">FY</th>
                  <th className="px-4 py-2.5 text-right">Allocated</th>
                  <th className="px-4 py-2.5 text-right">Reserved</th>
                  <th className="px-4 py-2.5 text-right">Committed</th>
                  <th className="px-4 py-2.5 text-right">Spent</th>
                  <th className="px-4 py-2.5 text-right">Available</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.map((b: { id: string; code: string; name: string; financialYear: string; summary: { allocatedAmount: string; reservedAmount: string; committedAmount: string; spentAmount: string; availableAmount: string; status: string } }) => (
                  <tr key={b.id} className="hover:bg-[#E7E1D9]">
                    <td className="px-4 py-2.5"><div className="font-medium text-[#363B43]">{b.name}</div><div className="text-[11px] text-[#62666D] tabular-nums">{b.code}</div></td>
                    <td className="px-4 py-2.5 tabular-nums">{b.financialYear}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(b.summary.allocatedAmount)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[#93601D]">{formatINR(b.summary.reservedAmount)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[#9A5B13]">{formatINR(b.summary.committedAmount)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[#363B43]">{formatINR(b.summary.spentAmount)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{formatINR(b.summary.availableAmount)}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={b.summary.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Allocate Laboratory Budget">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Budget Code</Label><Input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="e.g., BDG-AIDS-2627" /></div>
            <div><Label>Financial Year</Label><Input required value={form.financialYear} onChange={(e) => setForm({ ...form, financialYear: e.target.value })} placeholder="2026-27" /></div>
          </div>
          <div><Label>Budget Name</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g., AI&DS Lab Annual Budget" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Laboratory</Label>
              <Select value={form.laboratoryId} onChange={(e) => setForm({ ...form, laboratoryId: e.target.value })}>
                <option value="">General / All Labs</option>
                {(labs ?? []).map((l: { id: string; shortName: string; name: string }) => (
                  <option key={l.id} value={l.id}>{l.shortName} — {l.name}</option>
                ))}
              </Select>
            </div>
            <div><Label>Allocated Amount (INR)</Label><Input type="number" min="0" step="0.01" required value={form.allocatedAmount} onChange={(e) => setForm({ ...form, allocatedAmount: e.target.value })} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={createMut.isPending}>{createMut.isPending ? 'Saving...' : 'Allocate Budget'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function InvoicesPage() {
  const qc = useQueryClient();
  const [payTarget, setPayTarget] = useState<{ id: string; num: string; balance: number } | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [method, setMethod] = useState('NEFT');
  const [refNo, setRefNo] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['invoices'],
    queryFn: async () => (await api.get('/invoices')).data.data,
  });

  const payMut = useMutation({
    mutationFn: () =>
      api.post(`/invoices/${payTarget!.id}/pay`, {
        amount: Number(payAmount),
        paymentMethod: method,
        paymentRef: refNo || undefined,
      }),
    onSuccess: () => {
      toast.success('Payment recorded.');
      setPayTarget(null);
      qc.invalidateQueries({ queryKey: ['invoices'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Invoices & Payments" subtitle="Track vendor invoices and record partial or full payments." />
      <Card>
        {isLoading ? <TableSkeleton /> : error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => refetch()} /> : data.length === 0 ? (
          <EmptyState title="No invoices recorded yet" description="Invoices linked to issued purchase orders will appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#C8C4BE] bg-[#E7E1D9] text-[#62666D]">
                <tr>
                  <th className="px-4 py-2.5">Invoice #</th>
                  <th className="px-4 py-2.5">PO #</th>
                  <th className="px-4 py-2.5">Vendor</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="px-4 py-2.5 text-right">Paid</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D9]">
                {data.map((inv: { id: string; invoiceNumber: string; invoiceDate: string; totalAmount: string; paidAmount: string; status: string; purchaseOrder: { poNumber: string }; vendor: { companyName: string } }) => {
                  const balance = Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
                  return (
                    <tr key={inv.id}>
                      <td className="px-4 py-2.5 font-medium tabular-nums">{inv.invoiceNumber}</td>
                      <td className="px-4 py-2.5 tabular-nums">{inv.purchaseOrder.poNumber}</td>
                      <td className="px-4 py-2.5">{inv.vendor.companyName}</td>
                      <td className="px-4 py-2.5">{formatDate(inv.invoiceDate)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-medium">{formatINR(inv.totalAmount)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[#363B43]">{formatINR(inv.paidAmount)}</td>
                      <td className="px-4 py-2.5"><StatusBadge status={inv.status} /></td>
                      <td className="px-4 py-2.5 text-right space-x-1.5">
                        {(inv.status === 'UNPAID' || inv.status === 'PARTIALLY_PAID') && balance > 0 && (
                          <Button size="sm" onClick={() => { setPayTarget({ id: inv.id, num: inv.invoiceNumber, balance }); setPayAmount(balance.toFixed(2)); }}>
                            Record Payment
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={Boolean(payTarget)} onClose={() => setPayTarget(null)} title={`Record Payment — ${payTarget?.num ?? ''}`} description={`Remaining balance: ${formatINR(payTarget?.balance ?? 0)}`}>
        <form onSubmit={(e) => { e.preventDefault(); payMut.mutate(); }} className="space-y-4">
          <div><Label>Amount (INR)</Label><Input type="number" step="0.01" min="0.01" required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} /></div>
          <div><Label>Method</Label><Select value={method} onChange={(e) => setMethod(e.target.value)}>{['NEFT', 'RTGS', 'IMPS', 'CHEQUE', 'BANK_TRANSFER', 'CORPORATE_CARD'].map((m) => <option key={m} value={m}>{m}</option>)}</Select></div>
          <div><Label>Reference Number</Label><Input value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="UTR / Cheque reference" /></div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button type="submit" disabled={payMut.isPending}>Save Payment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
