# Document Dispatch Tracker

A lightweight business process automation application for recording and reconciling the dispatch of invoices, credit notes and debit notes. Originally developed for an operational workflow in the paper and pulp trading industry, this anonymized portfolio edition uses Google Sheets and Google Apps Script.

## Business problem

Physical financial documents sent to suppliers by courier or hand delivery require a searchable dispatch register and a way to follow up on unverified deliveries. The application brings data entry, master data management, record retrieval and delivery reconciliation into one interface. Its intended benefits are reduced repetitive entry, more consistent destination data and better visibility of pending deliveries. No quantified business impact is claimed.

## Key features

- Invoice, credit note and debit note dispatch recording.
- Context-aware autocomplete: company → destination city → PIN code → official address.
- Automatic creation of company and address master records when new values are entered.
- Searchable dispatch history, expandable record details and pagination.
- Pending-delivery queue with company and docket filters, delivery confirmation and status reversal.
- Record editing and deletion; conditional courier fields; light/dark themes.
- Client-side data snapshot for responsive filtering; Apps Script locks around writes.

### Cascading autocomplete

The application loads company and address masters into browser memory. Selecting a known company narrows the city suggestions; company and city narrow the PIN suggestions; company, city and PIN narrow the address suggestions. HTML datalists permit new values as well as existing ones. Hidden identifiers link transactions to master records. The backend appends new master records when the submitted flags indicate new entities. This is relational-style modelling, not a database-enforced relational schema.

## Architecture

```mermaid
flowchart TD
    UI[HTML / JavaScript / Tailwind CSS] --> GAS[Google Apps Script]
    GAS --> C[Master_Company]
    GAS --> A[Master_Addresses]
    GAS --> I[Invoices]
    C -->|Company ID| A
    C -->|Company ID| I
    A -->|Address ID| I
```

| Sheet | Purpose | Key |
| --- | --- | --- |
| Master_Company | Company master | Company ID |
| Master_Addresses | Company-specific destinations | Address ID; Company ID reference |
| Invoices | Dispatch transactions and delivery status | Entry No.; company and address references |

## Repository files

- `index.html` — interface, client-side logic and synthetic browser demo.
- `Code.gs` — Apps Script backend and sheet initialization.
- `appsscript.json` — Apps Script manifest with owner-only web app access by default.
- `.gitignore` — excludes common local configuration files.

## Try the demo

Open `index.html` in a modern browser, or publish the repository through GitHub Pages (main branch, root directory). Click **Explore demo**. No credentials are needed.

The preview opens with 36 fictional dispatch records (18 Sent, 18 Delivered), six suppliers and 15 saved destinations across multiple cities, with invoices, credit notes, debit notes, courier and hand delivery, varied dates and remarks. The larger dataset supports filtering, pagination and testing delivery reconciliation.

On your first visit, a ten-step interactive walkthrough introduces the app, asks you to choose an existing supplier and destination, create a sample courier dispatch, search and inspect the saved record, filter the Sent Queue by docket, confirm delivery, and verify the delivered record in Search. It highlights the actual interface controls and unlocks Next only after the task is completed. Use **Start / restart guide**, **Skip guide**, or **Reset demo data** to explore at your own pace. The guide remembers completion or dismissal in browser local storage when available; records themselves are held only in memory and disappear on reload. Reset removes all practice changes and restores the fictional starting dataset.

The demo does not connect to Google Sheets. The walkthrough and reset controls are only enabled in browser demo mode. Internet access is needed for the Tailwind CDN and Google Fonts.

## Deploy a private Google Sheets-backed instance

1. Create a new, empty Google spreadsheet under an account you control. Do not use the original employer's data.
2. Open Extensions → Apps Script. Paste `Code.gs` into the script editor and create an HTML file named `index` containing `index.html`.
3. In Project Settings, enable display of `appsscript.json` and replace its contents with the supplied manifest.
4. Under Script Properties, add `SPREADSHEET_ID` with the ID of your new spreadsheet (the part between `/d/` and `/edit` in its URL).
5. Run `setupDatabase` in the editor and authorize the required permissions. It creates the three sheets if missing.
6. Deploy → New deployment → Web app. Execute as yourself and restrict access to yourself. Open the deployment URL and click Log In.
7. Optionally configure `SPREADSHEET_URL` in your private copy of `index.html` to enable the spreadsheet shortcut. Do not commit the private copy or its URL.

The button is an entry screen, not authentication. Do not deploy this backend to anonymous users or broadly shared audiences. Google deployment permissions are the access boundary in this edition. Logout closes the UI, not the Google session. GitHub Pages hosts only the synthetic demo; it does not run Apps Script.

## Limitations and roadmap

- Server-side validation and authorization for a multi-user deployment need further development.
- Spreadsheet-backed storage lacks enforced foreign keys and atomic multi-sheet transactions; cached master data can become stale.
- Sequential IDs can be reused after deleting the last row. Use a durable sequence or UUIDs in a future revision.
- Dynamic HTML rendering and spreadsheet formula injection require hardening before accepting untrusted input.
- Full dataset retrieval and client-side pagination limit scalability.
- Add audit logging, soft deletion, automated tests, modular frontend code, and optionally courier API integration and reporting on delivery lead times.

## Development and verification

Originally co-developed with Claude and Gemini as an AI-assisted MIS and business process digitization project. The portfolio edition removes organization branding, credentials and the original spreadsheet URL, introduces a synthetic in-memory demo and uses explicit spreadsheet configuration. Frontend and backend JavaScript syntax were checked with Node.js. The demo's expanded dataset, guided action gating, mock creation, delivery confirmation, and reset logic were exercised in a Node.js state-model test. Live Apps Script deployment and full browser end-to-end testing have not been performed for this edition.

## Publication and data privacy

No original operational dataset is included. Sample records are fictional. Confirm that you have permission to publish employer-related source code before making this repository public. Rotate any credentials used in the original implementation and review existing deployment and spreadsheet permissions. No software license is granted by this README; add an appropriate license only after confirming ownership and publication rights.
