import React, { useEffect } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-[9px] text-sm font-medium transition-all duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap',
  {
    variants: {
      variant: {
        primary:
          'bg-[#E6A375] text-[#363B43] font-semibold hover:bg-[#D38B5D] active:bg-[#C77B4D] shadow-apricot',
        navy:
          'bg-[#363B43] text-[#F1EBE4] hover:bg-[#292D34] shadow-sm',
        outline:
          'border border-[#C8C4BE] bg-[#F1EBE4] text-[#363B43] hover:bg-[#E7E1D9] hover:border-[#9E9991]',
        ghost:
          'text-[#62666D] hover:bg-[#E7E1D9] hover:text-[#363B43]',
        danger:
          'bg-[#A74444] text-[#F8F4EF] hover:bg-[#8E3737] shadow-sm',
        success:
          'bg-[#3F7652] text-[#F8F4EF] hover:bg-[#335F42] shadow-sm',
      },
      size: {
        sm: 'h-8 px-3 text-xs rounded-[8px]',
        md: 'h-9 px-4 text-[13px]',
        lg: 'h-11 px-5 text-sm rounded-[10px]',
        icon: 'h-9 w-9 p-0',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  ),
);
Button.displayName = 'Button';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-[8px] border border-[#C8C4BE] bg-[#F8F4EF] px-3 py-1.5 text-[13px] text-[#363B43] placeholder:text-[#777D85] transition-all duration-150 hover:border-[#9E9991] focus:border-[#E6A375] focus:bg-[#FCF9F5] focus:outline-none focus:ring-2 focus:ring-[#E6A375]/35 disabled:cursor-not-allowed disabled:bg-[#E5E0D9] disabled:text-[#62666D]',
      className,
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[88px] w-full rounded-[8px] border border-[#C8C4BE] bg-[#F8F4EF] px-3 py-2 text-[13px] text-[#363B43] placeholder:text-[#777D85] transition-all duration-150 hover:border-[#9E9991] focus:border-[#E6A375] focus:bg-[#FCF9F5] focus:outline-none focus:ring-2 focus:ring-[#E6A375]/35',
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-[8px] border border-[#C8C4BE] bg-[#F8F4EF] px-3 py-1.5 text-[13px] text-[#363B43] transition-all duration-150 hover:border-[#9E9991] focus:border-[#E6A375] focus:bg-[#FCF9F5] focus:outline-none focus:ring-2 focus:ring-[#E6A375]/35',
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn('block text-xs font-medium text-[#363B43] mb-1.5', className)}
      {...props}
    />
  );
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-[12px] border border-[#C8C4BE] bg-[#F1EBE4] shadow-card transition-all duration-200',
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex items-center justify-between px-5 py-3.5 border-b border-[#D8D3CC]', className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('font-display text-[15px] font-semibold text-[#363B43] tracking-[-0.01em]', className)}
      {...props}
    />
  );
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-5 py-4', className)} {...props} />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton-shimmer rounded-[8px]', className)} />;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#292D34]/55 p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'w-full rounded-[16px] border border-[#C8C4BE] bg-[#F1EBE4] shadow-elevated max-h-[90vh] flex flex-col animate-scale-in overflow-hidden',
          wide ? 'max-w-3xl' : 'max-w-lg',
        )}
      >
        <div className="flex items-start justify-between border-b border-[#C8C4BE] bg-[#E7E1D9] px-6 py-4">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[#363B43]">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-[#62666D]">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[8px] p-1.5 text-[#62666D] transition-colors hover:bg-[#D8D3CC] hover:text-[#363B43]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5 bg-[#F8F4EF]">{children}</div>
      </div>
    </div>
  );
}
