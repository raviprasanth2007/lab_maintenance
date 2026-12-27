import React from 'react';
import { AlertCircle, Inbox, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn, humanizeEnum } from '@/lib/utils';
import { Button, Card, Skeleton } from '@/components/ui';

const STATUS_STYLES: Record<string, { badge: string; dot: string }> = {
  // Inventory conditions
  AVAILABLE: { badge: 'bg-[#DDE9DF] text-[#3F7652] border-[#B8D1BE]', dot: 'bg-[#3F7652]' },
  IN_USE: { badge: 'bg-[#DFE6EB] text-[#526777] border-[#C1CED7]', dot: 'bg-[#526777]' },
  DAMAGED: { badge: 'bg-[#F4E4CB] text-[#93601D] border-[#DEC49A]', dot: 'bg-[#93601D]' },
  UNDER_REPAIR: { badge: 'bg-[#F4E4CB] text-[#93601D] border-[#DEC49A]', dot: 'bg-[#93601D]' },
  MISSING: { badge: 'bg-[#F3DADA] text-[#A74444] border-[#DCBBBB]', dot: 'bg-[#A74444]' },
  RETIRED: { badge: 'bg-[#E5E2DD] text-[#62666D] border-[#C8C4BE]', dot: 'bg-[#777D85]' },
  DISPOSED: { badge: 'bg-[#E5E2DD] text-[#62666D] border-[#C8C4BE]', dot: 'bg-[#777D85]' },

  // Request & PO lifecycle
  DRAFT: { badge: 'bg-[#E5E2DD] text-[#62666D] border-[#C8C4BE]', dot: 'bg-[#777D85]' },
  SUBMITTED: { badge: 'bg-[#F4DCCB] text-[#7A441F] border-[#E6B898]', dot: 'bg-[#D38B5D]' },
  PENDING: { badge: 'bg-[#F4DCCB] text-[#7A441F] border-[#E6B898]', dot: 'bg-[#D38B5D]' },
  UNDER_REVIEW: { badge: 'bg-[#F4E4CB] text-[#93601D] border-[#DEC49A]', dot: 'bg-[#93601D]' },
  CLARIFICATION_REQUIRED: { badge: 'bg-[#F4E4CB] text-[#93601D] border-[#DEC49A]', dot: 'bg-[#93601D]' },
  APPROVED: { badge: 'bg-[#DDE9DF] text-[#3F7652] border-[#B8D1BE]', dot: 'bg-[#3F7652]' },
  PARTIALLY_APPROVED: { badge: 'bg-[#DFE6EB] text-[#526777] border-[#C1CED7]', dot: 'bg-[#526777]' },
  REJECTED: { badge: 'bg-[#F3DADA] text-[#A74444] border-[#DCBBBB]', dot: 'bg-[#A74444]' },
  ORDERED: { badge: 'bg-[#DFE6EB] text-[#526777] border-[#C1CED7]', dot: 'bg-[#526777]' },
  ISSUED: { badge: 'bg-[#DFE6EB] text-[#526777] border-[#C1CED7]', dot: 'bg-[#526777]' },
  PARTIALLY_DELIVERED: { badge: 'bg-[#F4E4CB] text-[#93601D] border-[#DEC49A]', dot: 'bg-[#93601D]' },
  PARTIALLY_RECEIVED: { badge: 'bg-[#F4E4CB] text-[#93601D] border-[#DEC49A]', dot: 'bg-[#93601D]' },
  DELIVERED: { badge: 'bg-[#E7E1D9] text-[#363B43] border-[#C8C4BE]', dot: 'bg-[#363B43]' },
  RECEIVED: { badge: 'bg-[#E7E1D9] text-[#363B43] border-[#C8C4BE]', dot: 'bg-[#363B43]' },
  REPAIR_COMPLETED: { badge: 'bg-[#DDE9DF] text-[#3F7652] border-[#B8D1BE]', dot: 'bg-[#3F7652]' },
  COMPLETED: { badge: 'bg-[#363B43] text-[#F1EBE4] border-[#292D34]', dot: 'bg-[#E6A375]' },
  CLOSED: { badge: 'bg-[#E5E2DD] text-[#363B43] border-[#C8C4BE]', dot: 'bg-[#62666D]' },
  CANCELLED: { badge: 'bg-[#E5E2DD] text-[#62666D] border-[#C8C4BE]', dot: 'bg-[#777D85]' },

  // Finance & priorities
  PAID: { badge: 'bg-[#DDE9DF] text-[#3F7652] border-[#B8D1BE]', dot: 'bg-[#3F7652]' },
  UNPAID: { badge: 'bg-[#F4E4CB] text-[#93601D] border-[#DEC49A]', dot: 'bg-[#93601D]' },
  PARTIALLY_PAID: { badge: 'bg-[#F4E4CB] text-[#93601D] border-[#DEC49A]', dot: 'bg-[#93601D]' },
  HEALTHY: { badge: 'bg-[#DDE9DF] text-[#3F7652] border-[#B8D1BE]', dot: 'bg-[#3F7652]' },
  WARNING: { badge: 'bg-[#F4E4CB] text-[#93601D] border-[#DEC49A]', dot: 'bg-[#93601D]' },
  CRITICAL: { badge: 'bg-[#F3DADA] text-[#A74444] border-[#DCBBBB]', dot: 'bg-[#A74444]' },
  OVER_BUDGET: { badge: 'bg-[#F3DADA] text-[#A74444] border-[#DCBBBB]', dot: 'bg-[#A74444]' },
  NOT_ALLOCATED: { badge: 'bg-[#E5E2DD] text-[#62666D] border-[#C8C4BE]', dot: 'bg-[#777D85]' },
  HIGH: { badge: 'bg-[#F4DCCB] text-[#7A441F] border-[#E6B898]', dot: 'bg-[#C77B4D]' },
  MEDIUM: { badge: 'bg-[#F4E4CB] text-[#93601D] border-[#DEC49A]', dot: 'bg-[#93601D]' },
  NORMAL: { badge: 'bg-[#E7E1D9] text-[#363B43] border-[#C8C4BE]', dot: 'bg-[#62666D]' },
  LOW: { badge: 'bg-[#F8F4EF] text-[#62666D] border-[#C8C4BE]', dot: 'bg-[#B9B4AC]' },
  REPORTED: { badge: 'bg-[#F4E4CB] text-[#93601D] border-[#DEC49A]', dot: 'bg-[#93601D]' },
  CONFIRMED: { badge: 'bg-[#DFE6EB] text-[#526777] border-[#C1CED7]', dot: 'bg-[#526777]' },
  IN_PROGRESS: { badge: 'bg-[#F4DCCB] text-[#7A441F] border-[#E6B898]', dot: 'bg-[#D38B5D]' },
  INDIVIDUAL: { badge: 'bg-[#E5E2DD] text-[#363B43] border-[#C8C4BE]', dot: 'bg-[#363B43]' },
  CONSUMABLE: { badge: 'bg-[#F4DCCB] text-[#7A441F] border-[#E6B898]', dot: 'bg-[#C77B4D]' },
  LOGIN_SUCCESS: { badge: 'bg-[#DDE9DF] text-[#3F7652] border-[#B8D1BE]', dot: 'bg-[#3F7652]' },
  LOGIN_FAILED: { badge: 'bg-[#F3DADA] text-[#A74444] border-[#DCBBBB]', dot: 'bg-[#A74444]' },
  GOODS_RECEIPT: { badge: 'bg-[#DDE9DF] text-[#3F7652] border-[#B8D1BE]', dot: 'bg-[#3F7652]' },
  OPENING_BALANCE: { badge: 'bg-[#E7E1D9] text-[#363B43] border-[#C8C4BE]', dot: 'bg-[#363B43]' },
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const style = STATUS_STYLES[status] || {
    badge: 'bg-[#E7E1D9] text-[#363B43] border-[#C8C4BE]',
    dot: 'bg-[#62666D]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap',
        style.badge,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', style.dot)} aria-hidden="true" />
      {humanizeEnum(status)}
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="h-[2px] w-8 rounded-full bg-[#E6A375] mb-2" aria-hidden="true" />
        <h1 className="font-display text-[26px] sm:text-[28px] font-semibold tracking-[-0.025em] text-[#363B43] leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-[14px] text-[#62666D] leading-relaxed max-w-2xl">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 no-print shrink-0">{actions}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = 'apricot',
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'apricot' | 'storm' | 'green' | 'amber' | 'red' | 'info' | 'emerald' | 'forest' | 'slate' | 'blue';
}) {
  const toneStyles: Record<string, { icon: string; hover: string }> = {
    apricot: { icon: 'bg-[#F4DCCB] text-[#363B43] border border-[#E6B898]', hover: 'hover:border-[#E6A375]' },
    emerald: { icon: 'bg-[#F4DCCB] text-[#363B43] border border-[#E6B898]', hover: 'hover:border-[#E6A375]' },
    blue: { icon: 'bg-[#F4DCCB] text-[#363B43] border border-[#E6B898]', hover: 'hover:border-[#E6A375]' },
    storm: { icon: 'bg-[#E5E2DD] text-[#363B43] border border-[#C8C4BE]', hover: 'hover:border-[#777D85]' },
    forest: { icon: 'bg-[#E5E2DD] text-[#363B43] border border-[#C8C4BE]', hover: 'hover:border-[#777D85]' },
    slate: { icon: 'bg-[#DFE6EB] text-[#526777] border border-[#C1CED7]', hover: 'hover:border-[#777D85]' },
    info: { icon: 'bg-[#DFE6EB] text-[#526777] border border-[#C1CED7]', hover: 'hover:border-[#526777]' },
    green: { icon: 'bg-[#DDE9DF] text-[#3F7652] border border-[#B8D1BE]', hover: 'hover:border-[#3F7652]' },
    amber: { icon: 'bg-[#F4E4CB] text-[#93601D] border border-[#DEC49A]', hover: 'hover:border-[#93601D]' },
    red: { icon: 'bg-[#F3DADA] text-[#A74444] border border-[#DCBBBB]', hover: 'hover:border-[#A74444]' },
  };
  const t = toneStyles[tone] || toneStyles.apricot;

  return (
    <Card
      className={cn(
        'group p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover',
        t.hover,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-medium text-[#62666D] truncate">{label}</p>
          <p className="mt-2 font-display text-[30px] font-bold tracking-[-0.03em] text-[#363B43] tabular-nums leading-none">
            {value}
          </p>
          {sublabel && <p className="mt-2 text-[12px] text-[#777D85] truncate">{sublabel}</p>}
        </div>
        <div className={cn('rounded-[10px] p-2.5 shrink-0 transition-transform duration-200 group-hover:scale-105', t.icon)}>
          <Icon className="h-[18px] w-[18px]" />
        </div>
      </div>
    </Card>
  );
}

export function EmptyState({
  title = 'No records found',
  description = 'Try adjusting your search criteria or add a new record to get started.',
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-4 text-center animate-fade-in">
      <div className="rounded-[12px] border border-[#C8C4BE] bg-[#E7E1D9] p-3.5 text-[#62666D]">
        <Inbox className="h-5 w-5" />
      </div>
      <h3 className="mt-3.5 font-display text-[15px] font-semibold text-[#363B43]">{title}</h3>
      <p className="mt-1 max-w-sm text-[13px] text-[#62666D] leading-relaxed">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message = 'Failed to load data from server.',
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-[#DCBBBB] bg-[#F3DADA] py-10 px-4 text-center animate-fade-in">
      <div className="rounded-full bg-[#EBC6C6] p-2.5 text-[#A74444]">
        <AlertCircle className="h-5 w-5" />
      </div>
      <p className="mt-3 text-sm font-medium text-[#7D2E2E]">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-3.5" onClick={onRetry}>
          Try Again
        </Button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="p-5 space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

export function PaginationControls({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (next: number) => void;
}) {
  if (total === 0) return null;
  return (
    <div className="flex items-center justify-between border-t border-[#D8D3CC] bg-[#F8F4EF] px-4 py-3 text-xs text-[#62666D]">
      <span className="tabular-nums">
        Page <strong className="font-semibold text-[#363B43]">{page}</strong> of{' '}
        <strong className="font-semibold text-[#363B43]">{totalPages}</strong>{' '}
        <span className="text-[#9E9991]">·</span> {total} records
      </span>
      <div className="flex items-center gap-1.5">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </Button>
        <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
