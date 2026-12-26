import { Car } from 'lucide-react';
import { Outlet } from 'react-router-dom';

/**
 * Minimal layout for public token pages (/enrolment-forms/:token and /shared-reports/:token).
 * No session, no private shell, no analytics.
 */
export function PublicLayout() {
  return (
    <div className="min-h-screen bg-slate-50 text-zinc-950">
      <header className="no-print border-b border-slate-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-3xl items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Car className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold leading-tight text-black">FirstGear Driving School</p>
            <p className="text-[11px] text-slate-600">Secure public link</p>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-3 py-5 sm:px-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}
