# AI & ML roadmap

Where AI can save real time at Envirotech, ranked by **value ÷ effort**, with what each needs.

One principle runs through all of it: **AI drafts and recommends; a person approves.** Envirotech signs compliance documents and process designs that regulators and clients rely on. An AI that writes "like the manager" should produce a draft the manager reviews in one minute, not send things in their name. This also keeps the company protected if a model gets something wrong.

Each item becomes one more switchable module (see `apps/api/src/modules/catalog.ts`), so it can be tried with a few users and switched off without a deploy.

---

## Tier 1: build first (data already exists in the platform)

### 1. Plant anomaly early-warning (ML, no LLM needed)
- **What:** learn each plant's normal pattern from its daily readings and warn *before* a value breaks its limit ("BOD rising 3 days in a row; at this rate it crosses 30 mg/L on Thursday").
- **How:** per-plant rolling statistics + a simple trend model (linear trend / Holt-Winters; isolation forest later). Runs nightly inside the existing job scheduler.
- **Needs:** ~30 days of readings per plant. The O&M logbook is already collecting them.
- **Value:** avoids failed inspections and emergency site visits.

### 2. Compliance document drafting (LLM)
- **What:** "Draft the Environmental Statement (Form V) for Sahyadri Pharma": the assistant fills the form from the plant's readings, sludge and chemical logs, and last year's submission, then marks every number it could not find.
- **How:** an LLM (e.g. Claude) with the platform's data passed in as context; output saved as a Word file for review.
- **Value:** hours of copy-paste per client per year, repeated for every client.

### 3. Quote builder from past work (LLM + search)
- **What:** for a new enquiry ("50 KLD STP, housing society"), find the most similar past quotes and draft a new one: equipment list, sizing, price range.
- **How:** store past proposals (like the Karad 35 KLD offer) as text; search by similarity (pgvector inside the same Postgres, free); the LLM drafts, an engineer edits.
- **Value:** faster quotes → more enquiries won. The enquiry module already tracks the win rate, so the effect is measurable.

### 4. Revenue & cash-flow view (plain analytics, no AI needed)
- **What:** monthly revenue (won enquiries, project billing milestones), costs (expenses), margin per project, pipeline value × win rate = expected revenue for next quarter.
- **How:** SQL + charts on data the platform already has. Add a `Invoice`/`Payment` table for actual billing.
- **Value:** the owner sees the month's numbers without a spreadsheet.

## Tier 2: next, once Tier 1 is in use

### 5. Supplier & price intelligence
- **What:** a price book of what Envirotech buys (blowers, pumps, membranes, PAC/alum/polymer, pipes), price history, and **suppliers near each project site**.
- **How:**
  - Prices: record every purchase from the Expenses module (already there) → price trend per item. Add supplier quotes as they arrive.
  - Nearby suppliers: OpenStreetMap / Overpass API (free) or Google Places API (free monthly credit) to list industrial suppliers within N km of a site's location.
  - Market prices: use official APIs or supplier price lists sent by email. **Avoid scraping sites like IndiaMART**: their terms forbid automated scraping, they block it, and the data is unreliable. A daily email-in of supplier quotes, parsed by an LLM, gives cleaner data legally.
- **Value:** better purchase prices and faster procurement for remote sites.

### 6. Field assistant for technicians (LLM + photos)
- **What:** technician photographs the aeration tank / log sheet → readings are read from the photo and entered; the assistant suggests likely causes ("foaming + low DO → check blower / diffusers").
- **How:** vision-capable LLM; troubleshooting grounded in the company's own SOPs.
- **Value:** less typing on site, faster fixes, knowledge of senior engineers available to juniors.

### 7. Meeting & call notes → tasks
- **What:** paste call notes or a WhatsApp summary → tasks, follow-up dates and compliance items are created in the right project/enquiry for approval.

## Tier 3: be careful

### 8. Hiring support
- **Good uses:** screening CVs against a job's required skills, scheduling interviews, salary **benchmarking** against public market data for the role and city.
- **Avoid:** automated rejection decisions, or using AI to push offers below fair market pay. Indian labour law (minimum wages, Code on Wages 2019) applies, automated screening can discriminate unfairly, and a person must make the final decision. Low pay also raises turnover, which costs more than the savings in a 10-person firm.

### 9. "Decide like the manager"
- Useful form: a **recommendation with reasons** ("Prioritise the Karad commissioning: CTO for this client expires in 25 days and 2 tasks are overdue"), built from the platform's data, which the manager accepts or overrides. Track how often recommendations are accepted to know when to trust them.
- Not recommended: autonomous decisions on money, staff, or regulatory submissions.

---

## Suggested order and rough effort
| Step | Item | Effort | Depends on |
|---|---|---|---|
| 1 | Revenue & cash-flow view | 1 week | billing table |
| 2 | Anomaly early-warning | 1–2 weeks | 30+ days of readings |
| 3 | Compliance drafting | 2 weeks | LLM API key, form templates |
| 4 | Quote builder | 2–3 weeks | past proposals collected |
| 5 | Supplier & price book | 2 weeks | purchase history |
| 6 | Field assistant | 3 weeks | SOP documents |

## Costs
- Analytics and anomaly detection: free (runs on the existing server).
- LLM features: pay per use. Drafting a document costs a few rupees; set a monthly budget cap in the API provider's console.
- Data privacy: send only the fields needed; client data stays in your database, never used to train the provider's models (check the provider's data-use terms and pick a zero-retention option where offered).
