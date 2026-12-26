import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  disabled?: boolean;
}

type RadixTabsProps = React.ComponentProps<typeof TabsPrimitive.Root>;

export type TabsProps = Omit<RadixTabsProps, 'onChange'> & {
  /** Optional shorthand API rendering a full underline TabsList from items. */
  items?: TabItem[];
  activeId?: string;
  onChange?: (id: string) => void;
  'aria-label'?: string;
};

function Tabs({
  className,
  items,
  activeId,
  onChange,
  'aria-label': ariaLabel,
  children,
  ...props
}: TabsProps) {
  if (items) {
    return (
      <TabsPrimitive.Root
        data-slot="tabs"
        value={activeId}
        onValueChange={onChange}
        className={cn('flex flex-col gap-0', className)}
        {...props}
      >
        <TabsList
          aria-label={ariaLabel ?? 'Section tabs'}
          className="w-full justify-start rounded-none border-b border-border bg-card p-0 px-2"
        >
          {items.map((item) => (
            <TabsTrigger
              key={item.id}
              value={item.id}
              disabled={item.disabled}
              className="group min-h-11 sm:min-h-10 rounded-none border-x-0 border-t-0 border-b-2 border-transparent bg-transparent px-3 shadow-none hover:border-slate-300 hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none"
            >
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[11px] font-semibold text-secondary-foreground group-data-[state=active]:bg-indigo-100 group-data-[state=active]:text-indigo-800">
                  {item.count}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        {children}
      </TabsPrimitive.Root>
    );
  }

  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn('flex flex-col gap-2', className)}
      {...props}
    >
      {children}
    </TabsPrimitive.Root>
  );
}

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        'erp-scroll inline-flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-muted p-1 text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "inline-flex min-h-10 sm:min-h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-transparent px-3 py-1 text-xs sm:text-sm font-medium whitespace-nowrap text-muted-foreground transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn('flex-1 outline-none', className)}
      {...props}
    />
  );
}

function TabPanel({
  id,
  activeId,
  children,
  className,
}: {
  id: string;
  activeId: string;
  children: React.ReactNode;
  className?: string;
}) {
  if (id !== activeId) return null;
  return (
    <div role="tabpanel" className={cn('pt-3', className)}>
      {children}
    </div>
  );
}

export { TabPanel, Tabs, TabsContent, TabsList, TabsTrigger };
