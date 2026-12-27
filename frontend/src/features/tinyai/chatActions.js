import { staffApi } from '@/features/staff/api';
import { datetimeLocalToIstIso } from '@/features/staff/utils';
import { queryKeys } from '@/lib/queryKeys';

/**
 * The only changes a chat button can make. Each one opens a confirmation form first and calls the
 * ERP as the signed-in user, so the ERP applies its normal role rules.
 */
export const WRITE_ACTIONS = {
  enquiry_contacted: {
    title: 'Mark as contacted',
    confirmLabel: 'Save follow-up',
    doneLabel: 'Contacted',
    success: 'Follow-up saved',
    dateLabel: 'Next follow-up (IST)',
    noteLabel: 'Note',
    defaultNote: 'Contacted.',
    noteMaxLength: 2000,
    askChannel: true,
    consequences: 'This adds a follow-up to the enquiry. A new enquiry moves to Contacted.',
    refresh: [queryKeys.enquiries.all(), queryKeys.today.staff()],
    run: (id, { at, note, channel }) =>
      staffApi.addFollowUp(id, { channel, note, nextFollowUpAt: datetimeLocalToIstIso(at) }),
  },
  enquiry_callback: {
    title: 'Schedule callback',
    confirmLabel: 'Schedule callback',
    doneLabel: 'Callback scheduled',
    success: 'Callback scheduled',
    dateLabel: 'Call back at (IST)',
    consequences: 'This changes the next follow-up time of the enquiry.',
    refresh: [queryKeys.enquiries.all(), queryKeys.today.staff()],
    run: async (id, { at }) => {
      const { version } = await staffApi.getEnquiry(id);
      return staffApi.updateEnquiry(id, { nextFollowUpAt: datetimeLocalToIstIso(at), version });
    },
  },
  lesson_callback: {
    title: 'Schedule callback',
    confirmLabel: 'Add to call list',
    doneLabel: 'Callback scheduled',
    success: 'Added to the call list',
    dateLabel: 'Call back at (IST)',
    noteLabel: 'Reason for the call',
    defaultNote: 'Call about this lesson.',
    noteMaxLength: 500,
    consequences: 'This adds a task to the operator call list.',
    refresh: [queryKeys.calls.all()],
    run: (id, { at, note }) =>
      staffApi.createCallTask({ lessonId: id, reasonText: note, dueAt: datetimeLocalToIstIso(at) }),
  },
};

/** Buttons may only open pages inside this app. */
export const isAppPath = (path) => /^\/(staff|owner|instructor|learner|parent)(\/[\w\-/]*)?(\?[^#]*)?$/.test(path ?? '');

/** Opens the print dialog with just this answer, where the user can choose "Save as PDF". */
export function printAnswer(contentElement, title) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  document.body.appendChild(frame);
  const page = frame.contentDocument;
  const style = page.createElement('style');
  style.textContent =
    'body{font:13px/1.5 system-ui,sans-serif;color:#000;margin:24px}h1{font-size:18px;color:#714b67}' +
    'table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}' +
    'th{background:#faf5f9}';
  const heading = page.createElement('h1');
  heading.textContent = title;
  page.title = `TinyAI - ${title}`;
  page.head.appendChild(style);
  page.body.append(heading, page.importNode(contentElement, true));
  frame.contentWindow.addEventListener('afterprint', () => frame.remove());
  frame.contentWindow.focus();
  frame.contentWindow.print();
}
