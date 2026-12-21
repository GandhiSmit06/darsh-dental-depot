# Clinic and counter rollout

## Where to start

1. In Shop → Home, choose Simple in English, Gujarati or Hindi. The large shortcuts use that language. Advanced opens the original dashboard. Mode is saved per account on this device.
2. In Inventory, open Batch planner. Use a distinct SKU per batch, record the expiry in Products, and print a QR label for that SKU. In Books → Sales bill or Purchase bill, use a keyboard scanner with Enter or scan with a supported camera. A second exact scan increments quantity. A supplier barcode must match the SKU. Never use the SKU from a different batch.
3. For a purchase, open Scan supplier bill. Cover bank and personal details. The image goes to Gemini for transcription. Check the supplier, reference, invoice date, quantity, rate before tax, GST, batch, expiry and gross total against the original. Unmatched lines are skipped. Correct the catalogue before posting. The scanner never posts a voucher.
4. Books → Khata lists bills, returns and payment records. Filter by party and check GSTIN and reference because billing names can overlap. Open a counter bill to settle all or part of its balance. Settle web orders in Orders. Daily summary uses the selected India date. Cash counting computes a variance and never posts an adjustment. The stock forecast uses a 30-day average and ignores unfulfilled orders. Check upcoming purchase arrivals and alternate batches before reordering.
5. Customers → Credit terms controls future web Pay Later requests only. Four days and no amount ceiling are the initial settings. Zero disables new credit. The one-open-order and owner approval rules remain. Doctors see website orders and outstanding amounts under Orders → My Khata. Counter identities must be matched separately before exposing any staff records to clinics.
6. Browse → Clinic lists lets a doctor save quantities and reminder dates on the current device, request a quote, compare items or transcribe a list. Price changes and reminders appear in Browse. Review the live cart before submitting. Delivery windows are preferences. Past addresses can be reused without replacing the profile.
7. Orders → Delivery runs lets the owner assign a rider by name, date and stop number, note failed attempts and reschedule. Google Maps receives addresses only when the owner follows the directions link. Use a single rider and up to four dispatched stops for the combined route. Cash export covers recorded cash for those orders. It does not settle accounts.
8. For a shipped order the doctor can display a six-digit handoff code. The owner verifies it before separately marking Delivered. The code lasts up to ten minutes with five attempts. Manual delivery remains available. Delivery verification does not verify money.
9. In Messages use Quick replies, share a product, reply to a message or attach a PDF up to 6 MB. The doctor checks the current price before adding an item. Quotes are conversations only. Product previews accept one review per doctor after a paid, delivered purchase.

10. Simple Mode supports F6 for dues, F8 for sales and F9 for purchases. On the daily report, Ask Books sends just the typed or dictated question to Gemini. The app uses the selected metric to calculate totals locally. Review the displayed date and metric before relying on an answer.
11. Use Print / PDF in Khata to save statements through the browser. Review the filters first. The owner grouping uses billing names, which may not uniquely identify a clinic.
12. React to a message with the heart button. The typing signal contains only a timestamp and participant identifiers. A missed call creates a conversation entry. The expiry job runs every minute.

## Deployment and checks

Apply migrations 12 through 15 in sequence once. Release the frontend after migration. Preserve the private schema, existing payment guard, storage policies and private bucket. Roll back the UI first if needed. Do not delete ledger or confirmation data. The install manifest requires HTTPS and a supporting browser. An internet connection is required.

Use an isolated test database with two active doctors, one shop owner and a paid delivered order to exercise the rollback checks. Run the existing backend suite, lint the changed components and build both application and Worker. Use synthetic scans and isolated browser sessions for testing. Never test by submitting real payments or sending messages to real clinics.

## Further work

- Match counter customers to confirmed clinic IDs before cross-channel statements or multi-bill allocations. Reconcile opening balances, cash and returns with Tally. Design year closing, reversible adjustments, exports, staff permissions and an audited restore drill with the owner.
- Add supplier directories, purchase order acknowledgement, shared multi-lot products and allocation across batches. Current batch tracking uses one SKU per lot.
- Add signed quote acceptance, delegated delivery logins, notification opt-ins, background push and full call history. Use approved messaging credentials and templates for automatic WhatsApp sends.
- Add account-synced lists, full translations, offline draft conflict handling, expanded business queries and scheduled reports. Lists and restock dates stay on this device. The owner's latest closing summary appears on the first notification refresh after 8:30 pm India time.
