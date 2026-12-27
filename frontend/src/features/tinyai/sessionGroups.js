import { addDaysDateOnly, istDateOnly, todayIst } from '@/lib/datetime';

/** Status of a session's latest answer: 'running', 'done', 'stopped' or 'failed'. */
export function sessionStatus(session) {
  return session.messages.findLast((message) => message.role === 'assistant')?.status ?? 'done';
}

/** Splits sessions into Today, Yesterday and Older by IST calendar day. Empty groups are left out. */
export function groupSessions(sessions, today = todayIst()) {
  const yesterday = addDaysDateOnly(today, -1);
  const groups = { Today: [], Yesterday: [], Older: [] };
  for (const session of sessions) {
    const day = istDateOnly(session.updatedAt);
    if (day === today) groups.Today.push(session);
    else if (day === yesterday) groups.Yesterday.push(session);
    else groups.Older.push(session);
  }
  return Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([label, items]) => ({ label, items }));
}
