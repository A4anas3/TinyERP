import {
  forwardRef,
  useId,
} from 'react';
import { cn } from '@/lib/utils';
import { Input as ShadcnInput } from './input';
import { Label as ShadcnLabel } from './label';
import { Textarea as ShadcnTextarea } from './textarea';

export function Field({ label, htmlFor, required, hint, error, className, children }) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      {label && (
        <ShadcnLabel htmlFor={htmlFor} className="gap-0">
          {label}
          {required && (
            <span className="ml-0.5 text-rose-600" aria-hidden="true">
              *
            </span>
          )}
        </ShadcnLabel>
      )}
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef(
  ({ className, hasError, ...props }, ref) => (
    <ShadcnInput
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        hasError && 'border-rose-500 focus-visible:border-rose-600 focus-visible:ring-rose-500/20',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export const Textarea = forwardRef(
  ({ className, hasError, rows = 3, ...props }, ref) => (
    <ShadcnTextarea
      ref={ref}
      rows={rows}
      aria-invalid={hasError || undefined}
      className={cn(
        hasError && 'border-rose-500 focus-visible:border-rose-600 focus-visible:ring-rose-500/20',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';

/**
 * Native <select> styled with shadcn/ui semantic tokens for broad compatibility
 * with standard HTML <option> children and form handling. For custom Radix dropdown
 * selects, use Select/SelectTrigger/SelectContent/SelectItem from '@/components/ui/select'.
 */
export const Select = forwardRef(
  ({ className, hasError, children, ...props }, ref) => (
    <select
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        'w-full rounded-md border border-input bg-card px-3 text-foreground shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70',
        'min-h-11 sm:min-h-9 py-1.5 text-xs sm:text-sm',
        hasError && 'border-rose-500 focus-visible:border-rose-600 focus-visible:ring-rose-500/20',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  ),
);
Select.displayName = 'Select';

export const CheckboxField = forwardRef(
  ({ label, description, id, className, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    return (
      <label
        htmlFor={inputId}
        className={cn(
          'flex min-h-11 sm:min-h-9 cursor-pointer items-start gap-2.5 rounded-md py-1 text-xs sm:text-sm text-foreground',
          props.disabled && 'cursor-not-allowed opacity-60',
          className,
        )}
      >
        <input
          ref={ref}
          id={inputId}
          type="checkbox"
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-input text-primary accent-primary focus-visible:ring-2 focus-visible:ring-ring"
          {...props}
        />
        <span className="flex flex-col">
          <span className="font-medium text-foreground">{label}</span>
          {description && <span className="text-xs text-muted-foreground">{description}</span>}
        </span>
      </label>
    );
  },
);
CheckboxField.displayName = 'CheckboxField';
