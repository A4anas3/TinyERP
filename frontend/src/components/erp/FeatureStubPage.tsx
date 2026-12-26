import { Layers } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { ModuleHeader } from '@/components/erp/ModuleHeader';

export interface FeatureStubPageProps {
  title: string;
  packageName: 'WP8' | 'WP9' | 'WP10';
  description: string;
  endpoints?: string[];
}

/**
 * Temporary placeholder rendered until the owning feature work package replaces its routes.tsx.
 */
export function FeatureStubPage({
  title,
  packageName,
  description,
  endpoints = [],
}: FeatureStubPageProps) {
  return (
    <div className="space-y-4">
      <ModuleHeader
        title={title}
        subtitle={`Ready for implementation by ${packageName}`}
        actions={<Badge tone="info">{packageName} module</Badge>}
      />
      <Card>
        <CardContent className="flex flex-col items-start gap-3 py-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-black">{title}</h2>
            <p className="mt-1 max-w-xl text-xs text-slate-700 sm:text-sm">{description}</p>
          </div>
          {endpoints.length > 0 && (
            <div className="w-full rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                Mapped Backend Endpoints
              </p>
              <ul className="space-y-1 font-mono text-[11px] text-zinc-900">
                {endpoints.map((ep) => (
                  <li key={ep}>{ep}</li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
