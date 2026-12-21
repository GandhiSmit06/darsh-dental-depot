# Darsh owner books

## Rollout plan

1. Keep Products, Orders and Inventory as the existing catalogue and online fulfilment tools. Open Books from Home or More. Use the same SKU and stock for website and counter sales.
2. Deploy private cost storage followed by the accounts migration. Only staff may read the books. Post vouchers through one transactional database function. Lock products in ID order, check stock and recheck totals, enforce a unique request and supplier reference, and allocate annual numbers only on success.
3. Start a sale with the clinic and its address. Pick stock by name or SKU. The selling rate includes tax. Purchase entries use unit cost before tax and the supplier bill reference. Review totals before posting. Print a separate counter invoice. Use the CRN and DBN series for full returns and keep original bills intact. Record actual payments separately if sold or bought on credit.
4. Use the day book for lookup, the dues list to settle credit, and the stock register to trace movements. Reports cover an Indian financial year (April–March), a month or a day. Export filtered records to CSV. Cross-check cash, bank, tax, counter, order and stock totals before switching systems.
5. Test staff and doctor access, duplicates, overpayment, cancellation, returns, insufficient stock, dates, GST, cost capture and rollback in isolated PostgreSQL. Test the frontend and both deployment targets. Reconcile against Tally before using these figures for filing.

## Accounting boundaries

Manual bills use local Gujarat transactions in INR. Counter sales have a separate POS series. Do not enter an online order as a second counter sale. Web sales use non-cancelled issued invoices. Web receipts use captured payments and COD collections. A missing historical cost leaves profit incomplete. Purchases change inventory value using weighted average cost at posting time. Backdating does not replay later costs. Stock counts and opening cost corrections are operational edits, not expense vouchers. Returns reverse the original cost basis. Record sales and purchase returns only once.

These are management reports. The trial balance reflects recorded activity, not a certified closing balance sheet. No opening balances, pre-migration stock movements, depreciation, bank feeds, Tally data sync, e-invoicing or tax filing are inferred. Supplier bills are purchase records, not invoices issued by Darsh. Keep original supplier documents. Compare all historical data with Tally, including opening balances, tax credits and any adjustments.
