import { CalendarDays, Car, ClipboardCheck, IndianRupee, PhoneCall, Users } from 'lucide-react';

const OFFICE_QUESTIONS = [
  'Which enquiry follow-ups are due today?',
  'Which RTO tests are coming up this week?',
  'Which learners have overdue fees?',
  'Are any vehicle papers or services due soon?',
];
const OFFICE_TOPICS = [
  { icon: PhoneCall, text: 'Enquiries and follow-ups' },
  { icon: CalendarDays, text: 'Lessons, licences and RTO tests' },
  { icon: Car, text: 'Vehicles, papers and services' },
  { icon: IndianRupee, text: 'Dues, invoices and payments' },
];
const SCHOOL_SCOPE = 'Answers come from live TinyERP records and follow your access rights.';

/** What the TinyAI page offers each role. Access itself is enforced by TinyAI and the ERP. */
export const ROLE_CONTENT = {
  OWNER: {
    scope: SCHOOL_SCOPE,
    suggestions: ['How much did we bill and receive this month?', ...OFFICE_QUESTIONS],
    topics: OFFICE_TOPICS,
  },
  STAFF: { scope: SCHOOL_SCOPE, suggestions: OFFICE_QUESTIONS, topics: OFFICE_TOPICS },
  INSTRUCTOR: {
    scope: 'Answers cover your own lessons, learners and earnings.',
    suggestions: [
      'What lessons do I have today?',
      'Which lesson notes do I still need to write?',
      'What should my next learner work on?',
      'How much have I earned this month?',
    ],
    topics: [
      { icon: CalendarDays, text: 'Your timetable' },
      { icon: ClipboardCheck, text: 'Lesson notes and learner progress' },
      { icon: IndianRupee, text: 'Your earnings' },
      { icon: Car, text: 'Breakdowns you reported' },
    ],
  },
  LEARNER: {
    scope: 'Answers cover your own lessons, progress, licence and fees.',
    suggestions: [
      'When is my next lesson?',
      'Which skills should I practise more?',
      'How much do I still have to pay?',
      'What are the next steps for my licence?',
    ],
    topics: [
      { icon: CalendarDays, text: 'Your lessons and classes' },
      { icon: ClipboardCheck, text: 'Your progress and mock tests' },
      { icon: IndianRupee, text: 'Your fees and payments' },
    ],
  },
  PARENT: {
    scope: 'Answers cover your own children, when the school allows parent access.',
    suggestions: [
      "When is my child's next lesson?",
      'How is my child progressing?',
      'Are any fees due?',
    ],
    topics: [
      { icon: Users, text: 'Your children at the school' },
      { icon: CalendarDays, text: 'Their lessons and progress' },
      { icon: IndianRupee, text: 'Their fees and payments' },
    ],
  },
};
