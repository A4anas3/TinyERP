import { CalendarDays, Car, IndianRupee, PhoneCall } from 'lucide-react';
import { AvatarVideo } from './AvatarVideo';
import { ServiceStatus } from './ServiceStatus';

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
      className="hidden w-44 shrink-0 flex-col gap-2 border-l border-slate-200 bg-white p-2 xl:flex"
    >
      <AvatarVideo />
      <div className="flex flex-wrap items-center justify-between gap-1 px-0.5">
        <p className="text-sm font-bold text-black">TinyAI</p>
        <ServiceStatus />
      </div>
      <ul className="space-y-1.5 px-0.5 text-[11px] leading-4 text-zinc-700">
        {TOPICS.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-1.5">
            <Icon className="mt-0.5 size-3.5 shrink-0 text-indigo-600" aria-hidden="true" />
            {text}
          </li>
        ))}
      </ul>
      <p className="mt-auto px-0.5 text-[10px] leading-3.5 text-zinc-700">
        TinyAI only reads records. A record changes only when you click a button and confirm.
      </p>
    </aside>
  );
}
