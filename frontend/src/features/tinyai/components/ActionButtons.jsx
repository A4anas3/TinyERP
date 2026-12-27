import { useState } from 'react';
import { ArrowUpRight, CalendarClock, Check, FileDown, MessageCircle, Phone, UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { dialNumber } from '@/lib/phone';
import { isAppPath, WRITE_ACTIONS } from '../chatActions';
import { ActionDialog } from './ActionDialog';
import { WhatsAppDialog } from './WhatsAppDialog';
import { WhatsAppStatus } from './WhatsAppStatus';

const actionKey = (row, action) => `${row.id}:${action.type}`;

function ActionButton({ action, done, onWrite, onExport }) {
  if (action.type === 'navigate' && isAppPath(action.path)) {
    return (
      <Button asChild variant="secondary" size="sm">
        <Link to={action.path}>
          <ArrowUpRight aria-hidden="true" />
          {action.label}
        </Link>
      </Button>
    );
  }
  if (action.type === 'export_pdf') {
    return (
      <Button type="button" variant="secondary" size="sm" onClick={onExport}>
        <FileDown aria-hidden="true" />
        {action.label}
      </Button>
    );
  }
  if (action.type === 'call' || action.type === 'whatsapp') {
    const number = dialNumber(action.phone);
    if (!number) return null;
    const whatsapp = action.type === 'whatsapp';
    if (whatsapp && action.record_id) {
      return (
        <Button type="button" variant="success" size="sm" onClick={onWrite}>
          <MessageCircle aria-hidden="true" />
          {action.label}
        </Button>
      );
    }
    return (
      <Button asChild variant={whatsapp ? 'success' : 'default'} size="sm">
        <a
          href={whatsapp ? `https://wa.me/${number}` : `tel:+${number}`}
          {...(whatsapp ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
          {whatsapp ? <MessageCircle aria-hidden="true" /> : <Phone aria-hidden="true" />}
          {action.label}
        </a>
      </Button>
    );
  }
  const config = WRITE_ACTIONS[action.type];
  if (!config) return null;
  const Icon = done ? Check : action.type === 'enquiry_contacted' ? UserCheck : CalendarClock;
  return (
    <Button type="button" variant="secondary" size="sm" disabled={done} onClick={onWrite}>
      <Icon aria-hidden="true" />
      {done ? config.doneLabel : action.label}
    </Button>
  );
}

/** Action buttons for the records an answer mentions. Unknown action types are not shown. */
export function ActionButtons({ actions, doneActions = [], whatsAppResults = {}, onWhatsAppResult, onDone, onExport }) {
  const [pending, setPending] = useState(null);
  const { rows = [], links = [], more_rows: moreRows = 0 } = actions ?? {};
  if (rows.length === 0 && links.length === 0) return null;

  return (
    <div className="space-y-2" aria-label="Actions" role="group">
      {rows.length > 0 && (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 sm:w-40 sm:shrink-0">
                <p className="truncate text-xs font-semibold text-black">{row.title}</p>
                {row.subtitle && <p className="truncate text-[11px] text-zinc-700">{row.subtitle}</p>}
              </div>
              <div className="flex flex-wrap gap-1.5 sm:justify-end">
                {whatsAppResults[row.id] && (
                  <WhatsAppStatus
                    result={whatsAppResults[row.id]}
                    onResult={(result) => onWhatsAppResult(row.id, result)}
                  />
                )}
                {row.actions.map((action) => (
                  <ActionButton
                    key={`${action.type}:${action.label}`}
                    action={action}
                    done={doneActions.includes(actionKey(row, action))}
                    onWrite={() => setPending({ row, action })}
                  />
                ))}
              </div>
            </li>
          ))}
          {moreRows > 0 && (
            <li className="px-3 py-2 text-[11px] text-zinc-700">
              {moreRows} more in this answer. Open the page to act on them.
            </li>
          )}
        </ul>
      )}
      {links.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {links.map((action) => (
            <ActionButton key={action.label} action={action} onExport={onExport} />
          ))}
        </div>
      )}
      {pending?.action.type === 'whatsapp' && (
        <WhatsAppDialog
          action={pending.action}
          row={pending.row}
          onClose={() => setPending(null)}
          onResult={(result) => onWhatsAppResult(pending.row.id, result)}
        />
      )}
      {pending && pending.action.type !== 'whatsapp' && (
        <ActionDialog
          action={pending.action}
          row={pending.row}
          onClose={() => setPending(null)}
          onDone={() => {
            onDone(actionKey(pending.row, pending.action));
            setPending(null);
          }}
        />
      )}
    </div>
  );
}
