# FirstGear live demo • The 7 AM rush and Car 7

Allow eight minutes. Use test accounts and test phone numbers. The times describe the story in IST. The application uses the real server clock.

## Before presenting

- Open Staff, Instructor, Learner and Owner in separate browser profiles. Check that each screen loads.
- Pick a future working Monday. Prepare 15 morning requests if you want to demonstrate that volume. Show one booking live. Plan Count means lessons for one learner.
- Choose Sneha's active 20-lesson package. Check its pickup address if demonstrating pickup. Prepare a second learner, a scooter package and a package with zero credits left.
- Prepare three separate BOOKED package lessons. One starts more than three hours from now, one starts in one to two hours, and one uses CAR-07 with a compatible spare available. Keep the cancellation examples separate from Car 7. A completed lesson cannot be cancelled.
- Have a different car blocked for garage work. Choose an instructor for sick leave who is separate from the Car 7 example.
- Prepare a logged trip, a service due soon, scooter insurance expiring next week and an owner report month with breakdown history. Use test data only. Rehearse the notification channel before promising live delivery.

## Act 1 • The 7 AM rush, four minutes

> Fifteen learners want morning lessons. One instructor is sick and a car is at the garage. I’ll show how reception finds a workable time for Sneha.

1. **Staff → Scheduling → Calendar.** Select Monday. Switch between By Instructor and By Vehicle. Point out occupied times and compare a 45-minute car lesson with a 30-minute scooter lesson. Mention the 6 AM to 8 PM operating window and morning and evening shifts.
2. **Staff → Instructors → select instructor → Add Leave.** Enter the morning interval and a sick-leave note. Return to Scheduling → Attention & Unconfirmed. Check affected lessons and the calendar for replacements. A successful reassignment may leave no outstanding issue.
3. **Find Slots & Book.** Choose Sneha, set both dates to Monday and tick Woman instructor only. Read the actual available card. If pickup is configured, explain that travel time also blocks the instructor and vehicle. The cards show possible starts every 15 minutes. Preferred Time applies to Preview Multi-day Plan. For one lesson click Book on the 7 AM card or offer the closest available time.
4. **Ask for agreement.** Say “Sneha, can you take Monday at 7 with this instructor?” Open the call or WhatsApp draft on a test number. If she asks for 8, save the request, go back and select 8 manually. Confirm only after agreement. Show the same lesson on Calendar and the package balance. Starting at 20 total, 0 used and 0 booked, one booking gives 1 booked and 19 left to book.
5. **Check the overlap.** Search for the second learner at 7:15. An instructor and car occupied from 7 to 7:45 cannot serve another learner at 7:15. Other pairs can still be free. For a stronger test, prepare the same pair in two sessions before saving the first booking. Verify the second cannot reserve that same pair.
6. **Learner → My Lessons.** Show Book Free Slot and Move on a separate future booking. Show a previously generated reminder for tomorrow. The day-before job runs hourly from 8 AM through 8 PM IST. Booking does not prove delivery.
7. **Staff → Scheduling → Lessons List → BOOKED → Cancel.** Enter a reason. Use separate bookings for the first two rows below. Refresh package totals after each action.

| Situation | Dialog choice | Expected result |
|---|---|---|
| More than 3 hours away | Cancelled by Learner | CANCELLED, credit released |
| Less than 3 hours away | Cancelled by Learner, Accept late count on, Waive late count off | LATE_CANCELLED, booked decreases by one and used increases by one |
| School cancels | Cancelled by School (no count) | CANCELLED, no credit used |

Exactly three hours is outside the default late window. Avoid testing at the boundary. With zero credits left, show Accept extra charge if 0 lessons left and verify the configured price before agreeing to any charge. The example rate is ₹450.

## Act 2 • Car 7 won’t start, four minutes

> It’s 6:15 AM. The learner is waiting at the gate. Our first job is to find another car and tell the learner what changed.

1. **Staff → Scheduling → Calendar → By Vehicle.** Show the original CAR-07 lesson. Note the learner, lesson number, time and instructor. Keep this separate from the garage car in Act 1.
2. **Instructor → Fuel & Breakdown → Report Breakdown.** Select CAR-07. Enter “Engine will not start. Learner waiting at pickup gate.” Add the test location and click Report Breakdown Now. Show My recent breakdown reports.
3. **Staff → Vehicles → Breakdowns.** Locate the report and click Acknowledge. Show In Repair when work starts. Leave it open until the car is actually back in service.
4. **Staff → Scheduling.** Refresh and find the original lesson number. Compare the replacement car, time and instructor. The system prefers a free compatible vehicle with fewer lessons over a 30-day window. If no replacement is free, open Attention & Unconfirmed and Calls. Offer an alternative and use Reassign when possible. The retry job runs every five minutes.
5. **Calls.** Check the change task. A vehicle-only change less than 60 minutes before start is urgent. Say “Your instructor will arrive in [replacement vehicle] at [time]. Does that work for you?” Record the real outcome. Verify the updated lesson in the learner account. An opened WhatsApp draft alone does not establish delivery.
6. **Staff → Vehicles → select vehicle.** Show Papers, Services, Fuel and Usage. Open the scooter’s Papers to show insurance expiry. Return to Vehicles → Reminders and show the upcoming service and insurance items if present.
7. **Traffic Fines.** Use the registration and exact time of the prepared trip. Enter a unique test challan, red-light offence and test amount. Save Fine, open the record and inspect the trace or click Retrace. Compare against Usage. A matched lesson identifies possible participants. Confirm who drove from supporting evidence. Leave uncertain cases unresolved.
8. **Owner → Fleet Costs & Owner Actions → Monthly Running Costs.** Select the prepared month. Show Breakdowns by vehicle, incident counts, downtime and running costs. Resolve the test breakdown after the repair demonstration.

> We can now answer three questions. Who has the next lesson? Has the learner been told? Which car keeps interrupting the schedule?
