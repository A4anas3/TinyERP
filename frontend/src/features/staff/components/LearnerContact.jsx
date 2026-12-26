import { Phone } from 'lucide-react';

export function LearnerContact({ phone, proposal }) {
  const digits = String(phone || '').replace(/\D/g, '');
  const national = digits.replace(/^0(?=\d{10}$)/, '');
  const number = national.length === 10 && !String(phone).trim().startsWith('+') ? '91' + national : national;
  if (!/^[1-9]\d{7,14}$/.test(number)) return <span>Phone unavailable</span>;

  const text = !proposal ? 'Hello from FirstGear Driving School. What lesson times, pickup location or instructor would you prefer?' : 'Hello from FirstGear Driving School. Can you confirm this lesson schedule?\n' +
    proposal + '\nPlease reply Yes to agree or let us know what needs to change.';
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
      <a className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-3 py-2 text-indigo-800 hover:bg-indigo-100"
         href={'tel:+' + number}>
        <Phone size={15} /> Call {phone}
      </a>
      <a className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-3 py-2 text-emerald-800 hover:bg-emerald-100"
         target="_blank" rel="noopener noreferrer" href={'https://wa.me/' + number + '?text=' + encodeURIComponent(text)}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path fillRule="evenodd" d="M12 1a11 11 0 1 1-5.3 20.6L1 23l1.5-5.6A11 11 0 0 1 12 1Zm0 2a9 9 0 0 0-7.4 14.1l-.9 3.2 3.3-.9A9 9 0 1 0 12 3Z" />
          <path d="M7 6.8q1.6-1 2.2.2l1 2.3q.2.6-1 1.7a8 8 0 0 0 4 3.6l1.2-1.4q.3-.3.8-.1l2.6 1.3q.5 2.6-2.8 3.2C10 17.1 4 10 7 6.8Z" />
        </svg>
        WhatsApp
      </a>
    </div>
  );
}
