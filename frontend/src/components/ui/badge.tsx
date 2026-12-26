import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-4 whitespace-nowrap transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 [&>svg]:pointer-events-none [&>svg]:size-3',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-border bg-secondary text-secondary-foreground',
        destructive: 'border-rose-300 bg-rose-50 text-rose-800',
        outline: 'border-border bg-card text-foreground',
        neutral: 'border-slate-300 bg-slate-100 text-zinc-900',
        primary: 'border-indigo-300 bg-indigo-50 text-indigo-800',
        success: 'border-emerald-300 bg-emerald-50 text-emerald-800',
        warning: 'border-amber-300 bg-amber-50 text-amber-900',
        danger: 'border-rose-300 bg-rose-50 text-rose-800',
        info: 'border-sky-300 bg-sky-50 text-sky-800',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

export type BadgeProps = React.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & {
    asChild?: boolean;
    tone?: BadgeTone;
    icon?: React.ReactNode;
  };

function Badge({
  className,
  variant,
  tone,
  icon,
  asChild = false,
  children,
  ...props
}: BadgeProps) {
  const Comp = asChild ? Slot : 'span';
  const resolvedVariant = variant ?? tone ?? 'neutral';

  if (asChild) {
    return (
      <Comp
        data-slot="badge"
        className={cn(badgeVariants({ variant: resolvedVariant }), className)}
        {...props}
      >
        {children}
      </Comp>
    );
  }

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant: resolvedVariant }), className)}
      {...props}
    >
      {icon && (
        <span className="shrink-0" aria-hidden="true">
          {icon}
        </span>
      )}
      {children}
    </Comp>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export { Badge, badgeVariants };
