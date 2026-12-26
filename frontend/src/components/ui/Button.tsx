import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        primary: 'bg-indigo-600 text-white hover:bg-indigo-700 active:bg-indigo-800 shadow-xs',
        secondary:
          'bg-white text-zinc-950 border border-slate-300 hover:bg-slate-50 active:bg-slate-100',
        success: 'bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 shadow-xs',
        warning: 'bg-amber-500 text-zinc-950 hover:bg-amber-600 active:bg-amber-700 shadow-xs',
        danger: 'bg-rose-600 text-white hover:bg-rose-700 active:bg-rose-800 shadow-xs',
        ghost: 'text-zinc-900 hover:bg-slate-100 active:bg-slate-200',
        link: 'text-indigo-700 underline-offset-4 hover:underline p-0 h-auto min-h-0',
      },
      size: {
        sm: 'min-h-11 sm:min-h-8 px-2.5 py-1.5 text-xs',
        md: 'min-h-11 sm:min-h-9 px-3.5 py-2 text-xs sm:text-sm',
        lg: 'min-h-11 sm:min-h-10 px-5 py-2.5 text-sm',
        icon: 'min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 p-2',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = 'Button';
