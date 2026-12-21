# Envirotech operations pilot

Design review of [95260dd](https://github.com/Achyut0617/envirotech-platform/tree/95260dd1bfecedc5071113f75cc19a2796abf411). This is a proposal based on source code, with no production data or interviews. It leaves the live application and database unchanged.

## Decision for management

Keep the existing React, Express and PostgreSQL application. Start with one team and two sites. Make every outstanding reading, exception, renewal, quote and invoice easy to find, assign and follow through. The business case is fewer missed follow-ups, less rework and more repeat service work. Verify demand and delivery costs before funding a larger rollout.

[Download the interactive concept](envirotech-pilot.html) using GitHub's **Download raw file**, then open the HTML locally. No sign-in or external resources are needed. The names and amounts are fictional, and the controls simulate actions within the page. Refreshing discards changes. Do not enter real project information.

- **Today** filters the manager's list. Assign a retest, plan a renewal, follow up on a payment or schedule a quote call. Scheduling a call leaves the obligation open.
- **Site log** demonstrates an incomplete draft. Enter the missing value to simulate submission for review. This does not perform a compliance assessment or sync to the server.
- **Pilot value** compares quote outcomes with added costs. Try the same win rate in both periods first. Use your own records to decide whether the work pays for itself.

## What to keep and what to change

The product already has connected clients, projects, site records, quote conversion, automated reminders and an installable web shell. The module switches make a small rollout feasible. Preserve the audit log, existing sign-in and client scoping. The most important changes concern how staff interpret what they see.

| Priority | Evidence in the current code | Product decision and acceptance check |
| --- | --- | --- |
| First | [Dashboard](../../apps/api/src/modules/dashboard/routes.ts#L54-L66) checks 36 hours. [Reading validation](../../apps/api/src/modules/om/routes.ts#L103-L129) accepts a timestamp without measurements and [flagging](../../apps/api/src/modules/om/routes.ts#L31-L40) skips missing values. | Configure required measurements per site and shift. Yesterday's reading, a blank entry and a network failure each have a distinct state. None can produce an all-clear. A recorded exception stays open until a named reviewer verifies a retest. |
| First | [Plant history](../../apps/api/src/modules/om/routes.ts#L110-L122) uses current limits. [The chart](../../apps/web/src/pages/PlantDetail.tsx#L102-L140) connects gaps. | Keep the applicable limits, effective date and approval with each assessment. A limit change must leave earlier assessments reproducible. Mark gaps in charts and show notes on tap. Flag any historical records without a known rule version. |
| First | [Compliance](../../apps/api/src/modules/compliance/routes.ts#L29-L94) allows 365 days, filters a 90-day range after pagination and creates a new item on each renewal request. | Apply one date rule to dashboard, reminders, lists and counts before pagination. Use site-local calendar dates for date-only deadlines. Test a 120-day reminder at 100 days, multiple pages, double taps and nonannual renewals. Confirm the next date and keep a single successor. |
| Before wider client access | [Client role](../../apps/api/src/lib/permissions.ts#L28-L40) has project read access. [Project export and detail](../../apps/api/src/modules/projects/routes.ts#L48-L146) include expense data for the client's own projects. | Confirm which costs are contractually shareable. Use explicit permissions for costing and a client-facing set of approved fields. Verify consistent results in API, dashboard, files and Excel for each role. |
| Sales | [Follow-ups](../../apps/api/src/modules/dashboard/routes.ts#L69-L77) show six dated records. [Enquiries](../../apps/api/prisma/schema.prisma#L128-L146) lack a responsible salesperson. | Require an owner and next action or a reason to close. Give undated records their own filter. Every summary opens its full list. Keep a contact history and log the reason for a lost quote. |
| Finance | [Conversion](../../apps/api/src/modules/enquiries/routes.ts#L53-L69) assigns the quote to the budget. The [schema](../../apps/api/prisma/schema.prisma) tracks expenses without an invoice or payment ledger. | Separate accepted value, estimated cost, actual direct costs, milestones, invoices and receipts. Reconcile with existing accounts, including partial payments and adjustments. Use paise or decimal values for new money fields. Never silently reinterpret existing budgets. |

## Design concept

![Proposed Envirotech manager dashboard and engineer site log using sample data](concept.png)

The illustration shows the target layout. The [interactive pilot](envirotech-pilot.html) demonstrates a subset of it. In the pilot, the manager sees both the incomplete entry and the pending retest under Site checks. Photo capture and persistent offline storage are future features.

### Walkthrough for the pilot team

1. Under Today, select Renewals. Check that there are two records, then choose Show all.
2. Open Riverbend ETP. Save a draft, enter a sample TSS value and simulate reconnecting. The manager should see Needs review, with no claim about water quality.
3. Schedule Willow Estate's next call. Verify the owner and date appear. Plan a payment follow-up and confirm the overdue balance stays unchanged.
4. Under Pilot value, set both win rates to 20% with the other example values unchanged. The added monthly cost should leave a ₹5,000 shortfall. Change the pilot rate to 25% and the example gives a ₹10,000 monthly increase and a three-month setup payback. These fictional amounts are for checking the arithmetic.

## Four workspaces, one system

**Manager.** Start with open exceptions, renewals, quotes without a next step, work ready to invoice and overdue balances. Each row shows the customer, owner, age and a specific action. Keep the original modules available for detailed work.

**Field engineer.** Open the assigned site directly or scan an approved site QR code. Show the site name and shift before input. Use large numeric fields with units, visible validation, an optional photo and a stable save action. Offer a reason for a missing test. Carry the entry timestamp separately from upload time. Test Marathi terminology with field staff before adding translated labels.

**Sales and accounts.** Let staff call from the record, log the outcome and select the next date. Show quote revisions and approved scope. Separate work delivered but not invoiced from invoiced but unpaid. Start with a read-only import from the accounting system. Match invoice identifiers, flag unmatched rows, and reconcile balances before building two-way integration.

**Client.** Show only approved reports, open requests, due dates and service history for the signed-in company. Keep working notes and internal margins private by default. Record who approved each report and when. Do not automatically send generated filings, change plant controls or mark a site compliant.

## Cross-platform implementation

The [existing PWA](../../apps/web/vite.config.ts#L6-L26) caches the shell. API data is network-only. Keep that approach for general client data. For field work, define a separate offline draft policy with an explicit expiry, user and site scope, and a clear sign-out policy. Avoid saving sensitive attachments on shared devices until the company approves how they are protected.

- Offer an install guide for iOS and iPadOS, Android installation, macOS Add to Dock, Chromium installation on Linux and a normal browser link for everyone. Add 192 and 512 pixel PNG icons, a maskable icon and an Apple touch icon. See [MDN installation support](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).
- Allow an authenticated engineer to store a local draft when connectivity drops. Use a unique submission ID and enforce it on the server. Show Draft, Pending upload, Synced, Conflict or Failed. Resume in the foreground and offer Retry because [background sync support varies](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API). Require renewed sign-in before sending if the session expired.
- Test loss of signal mid-save, app restart, double tap, server timeout after acceptance, two users editing one shift and switching accounts on a shared device. No data should disappear silently or become visible to another user.
- Test iPhone Safari and home-screen use, a lower-cost Android phone with Chrome, Mac Safari and Linux Chrome and Firefox. Check 320px width, keyboard navigation, 200% zoom, visible focus, screen-reader errors, large touch targets and network failures. Use a native wrapper only if real pilots show a need for device features or managed distribution that the PWA cannot meet.

## Commercial experiment

Pilot a recurring service for existing clients. Include an agreed visit schedule, monthly reviewed plant summary, evidence for open issues, and reminders for upcoming renewals. Specify which site visits, testing and emergency work cost extra. Start by asking three current clients whether they would pay for a trial and what evidence their internal reviewers actually need.

Use signed orders and reconciled delivery costs to decide whether to expand. The calculator models only changes in qualified quote wins. Incremental monthly contribution equals additional wins multiplied by contribution per win, less extra monthly costs. Payback is the one-time cost divided by a positive monthly contribution. This is a scenario, not a profit forecast. Count renewals separately if they are already in the quote cohort. Do not add outstanding invoices as new revenue or count time savings twice.

| Period | Owner | What to measure |
| --- | --- | --- |
| Weeks 1–2 | Operations lead and accounts | Baseline the previous comparable quarter. Audit due dates, missing readings, client exports, aged invoices and open quotes with no next action. Fix misleading states first. |
| Weeks 3–6 | Supervisor and field team | At two sites, compare complete on-time shifts divided by scheduled shifts, minutes per entry, duplicate uploads, time to verified closure and hours spent preparing reports. |
| Weeks 7–10 | Sales and accounts | Review undated leads weekly, qualified wins by source and service, contracts renewed out of those expiring, value delivered but unbilled, and overdue invoice balances after receipts. |
| Weeks 11–12 | Owner | Compare contribution after direct labour, travel, lab work, materials and other added operating costs. Expand only if records reconcile, no drafts are lost, and a repeatable benefit justifies the cost. Extend the trial if too few quotes have closed. |

Collect enough history to check whether trend alerts improve on simple site-specific rules before investing in forecasting. Automate report assembly from verified readings first. A reviewer must approve every external report.
