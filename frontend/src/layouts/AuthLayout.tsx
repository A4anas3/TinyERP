import type { ReactNode } from 'react';
import { Car } from 'lucide-react';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-3 py-8 sm:px-4">
      <div className="mb-5 flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
          <Car className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="text-base font-bold leading-tight text-black">FirstGear</p>
          <p className="text-xs font-medium text-slate-700">Driving School ERP · Pune</p>
        </div>
      </div>
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        {children}
      </div>
      <p className="mt-4 text-center text-[11px] text-slate-600">
        All times shown in IST (Asia/Kolkata)
      </p>
    </div>
  );
}
