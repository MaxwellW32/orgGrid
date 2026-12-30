import { addDays, formatDay, type Day } from "../lib/dates";

/** The statement of work of Telmid's new project in the demo data: what AI breaks down when the planning is shown. */
export function telmidSow(start: Day, end: Day): string {
  const by = (week: number) => formatDay(addDays(start, week * 7 + 4), true);
  return `STATEMENT OF WORK
Customer portal rebuild
Telmid Limited and Bluepeak

1. Background
Telmid's customer portal is ten years old. Customers cannot use it on a phone, it is offline for several hours most months, and about 40% of calls to the contact centre are about bills people cannot find or understand. Telmid wants a new portal that customers can use on any device to see and pay their bills and manage their service.

2. Term
Work starts on ${formatDay(start, true)} and ends on ${formatDay(end, true)}.

3. What Bluepeak will deliver

3.1 Portal design
Research with at least eight Telmid customers, then a clickable design of every screen for phone and desktop, following Telmid's brand. Telmid signs off the design before the build starts. Due ${by(3)}.

3.2 Sign-in and customer accounts
Customers register with their Telmid account number, sign in with a password and a one-time code, and reset a forgotten password themselves. Built as a Python (Flask) service. Due ${by(7)}.

3.3 Bills and payments
Customers see their last 24 months of bills, download each as a PDF and pay by card through Telmid's existing payment provider. Payments appear on the account within five minutes. Due ${by(11)}.

3.4 Service requests
Customers report a fault, ask to move their service and follow the progress of each request. Requests are passed to Telmid's existing ticket system through its API. Due ${by(14)}.

3.5 Moving existing customers
About 180,000 customer accounts are moved from the old portal's database to PostgreSQL. Bluepeak runs two trial moves and gives Telmid a report comparing old and new records after each one. No more than 0.1% of records may need fixing by hand. Due ${by(16)}.

3.6 Testing and launch
Automated tests of every main customer journey, a load test with 5,000 customers signed in at once, a security review, and two weeks of testing by Telmid's own staff. The new portal then goes live and the old one is switched off. Due ${formatDay(end, true)}.

4. What Telmid will provide
Access to the old portal's database and a test copy of the ticket system within two weeks of the start. One named person who can approve designs and accept each deliverable. Brand files and photographs.

5. Acceptance
Telmid has five working days to accept a deliverable or list what is missing. A deliverable is accepted when it does what section 3 describes and no serious fault is open.

6. Not included
Changes to Telmid's billing system, the contact centre's own software and a phone app.
`;
}
