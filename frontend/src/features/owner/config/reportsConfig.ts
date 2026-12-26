import type { ReportType } from '../types';

export interface ReportConfig {
  type: ReportType;
  label: string;
  description: string;
  containsPersonalData?: boolean;
}

export const REPORT_CONFIGS: readonly ReportConfig[] = [
  {
    type: 'SUMMARY',
    label: 'Summary',
    description: 'Billed vs received totals, expenses, enquiries, lessons, and pass rate.',
  },
  {
    type: 'INCOME_BY_COURSE',
    label: 'Income by Course',
    description: 'Enrolment counts and billed net income per course.',
  },
  {
    type: 'INCOME_BY_TYPE',
    label: 'Income by Type',
    description: 'Course fees, refresher, extra lessons, and licence service breakdown.',
  },
  {
    type: 'GST',
    label: 'GST Summary',
    description: 'Taxable amount, CGST, SGST, and total GST (excludes government fees).',
  },
  {
    type: 'EXPENSES',
    label: 'Expenses',
    description: 'All recorded expenses including fuel, service, papers, fines, rent, and salary.',
  },
  {
    type: 'VEHICLE_COST',
    label: 'Vehicle Running Cost',
    description: 'Per-vehicle fuel, service, paper, fine costs, km run, and downtime.',
  },
  {
    type: 'PAYROLL',
    label: 'Payroll',
    description: 'Instructor teaching hours, adjustments, and salary payouts.',
    containsPersonalData: true,
  },
  {
    type: 'DUES',
    label: 'Outstanding Dues',
    description: 'Learner balances, overdue amounts, and settlement status.',
    containsPersonalData: true,
  },
];

export function getReportLabel(type: string): string {
  return REPORT_CONFIGS.find((r) => r.type === type)?.label ?? type;
}

/**
 * Computes YYYY-MM-DD bounds for owner dashboard / report period presets in IST.
 */
export function getMonthStart(dateStr: string): string {
  return `${dateStr.slice(0, 7)}-01`;
}

export function getMonthValue(dateStr: string): string {
  return dateStr.slice(0, 7);
}
