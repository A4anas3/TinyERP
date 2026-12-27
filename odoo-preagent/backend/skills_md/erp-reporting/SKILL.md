---
id: erp-reporting
name: School Reporting SOP
description: Answer month-end, performance and daily summary questions for any area of the school from TinyERP totals.
triggers: ["report", "month end", "monthly summary", "income", "expenses", "payroll", "vehicle cost", "daily summary"]
tags: ["reporting", "finance", "fleet", "training", "calls"]
---
# School Reporting SOP

## Rules
1. Quote the totals TinyERP returns. Never add up a partial page of a list. For "how many", use totalItems.
2. Keep billed (earned) and received (cash in) separate. Government fees are not school income.
3. State the date range of every figure. Months are YYYY-MM and dates are YYYY-MM-DD, in IST.
4. If a tool is refused or fails, say which figure is missing. Never estimate it.
5. Dashboard, reports, payroll, pay rates, vehicle costs, shared links and settings are OWNER only. Tell staff that the owner can see them.
6. This skill is for live figures. For policy, how-to and teaching questions load `coaching-knowledge`.

## Which tool to use

| Question | Tools |
|---|---|
| Month end, income, GST | `erp_get_business_dashboard`, then `erp_get_report` for one detailed report |
| Expenses, fuel spend of the whole school | `erp_get_report` EXPENSES for totals (owner), `erp_list_expenses` for the rows |
| Payroll | `erp_list_payroll` for one month, `erp_list_payroll_history` for past months or one instructor, `erp_list_instructor_rates` |
| Dues, one bill, one receipt | `erp_list_dues`, `erp_get_invoice`, `erp_list_payments`, `erp_get_receipt`, `erp_list_credit_notes` |
| Vehicle cost by month | `erp_get_fleet_costs` |
| One vehicle | `erp_get_vehicle`, `erp_list_vehicle_papers`, `erp_list_vehicle_services`, `erp_list_vehicle_fuel`, `erp_list_vehicle_usage` |
| Papers due, breakdowns, fines | `erp_list_fleet_reminders`, `erp_list_breakdowns`, `erp_list_fines`, `erp_get_fine` |
| Enquiries and sign-ups | `erp_list_enquiries`, `erp_get_enquiry`, `erp_list_enrolments` |
| Licences and RTO | `erp_list_licence_cases`, `erp_get_licence_case`, `erp_list_rto_tests`, `erp_list_government_fees` |
| Lessons at risk | `erp_list_lessons_needing_attention`, `erp_list_unconfirmed_lessons` |
| Training quality | `erp_list_lesson_feedback`, `erp_list_mock_readiness`, `erp_list_classes` |
| Operator calls | `erp_get_call_summary`, `erp_list_call_tasks`, `erp_list_call_logs` |
| What is new for me | `erp_get_today_queue`, `erp_list_notifications` |

## Daily summary
1. `erp_get_today_queue`, `erp_get_call_summary` and `erp_get_fleet_overview`.
2. `erp_list_lessons_needing_attention` and `erp_list_unconfirmed_lessons`.
3. Lead with what needs action today, then the counts.
