import { CalendarDays, Car, IndianRupee, PhoneCall } from 'lucide-react';
import { ServiceStatus } from './ServiceStatus';
import { TinyAiAvatar } from './TinyAiAvatar';

const TOPICS = [
  { icon: PhoneCall, text: 'Enquiries and follow-ups' },
  { icon: CalendarDays, text: 'Lessons, licences and RTO tests' },
  { icon: Car, text: 'Vehicles, papers and services' },
  { icon: IndianRupee, text: 'Dues, invoices and payments' },
];

export function AssistantPanel() {
  return (
    <aside
      aria-label="About TinyAI"
      className="hidden w-56 shrink-0 flex-col items-center gap-3 border-l border-slate-200 bg-white p-4 xl:flex"
    >
      <TinyAiAvatar className="mt-4 size-20 rounded-3xl" />
      <p className="text-sm font-bold text-black">TinyAI</p>
      <ServiceStatus />
      <ul className="mt-2 w-full space-y-2.5 text-xs text-zinc-700">
        {TOPICS.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-2">
            <Icon className="mt-0.5 size-3.5 shrink-0 text-indigo-600" aria-hidden="true" />
            {text}
          </li>
        ))}
      </ul>
      <p className="mt-auto text-[11px] text-zinc-700">
        TinyAI only reads records. A record changes only when you click a button and confirm.
      </p>
    </aside>
  );
}
