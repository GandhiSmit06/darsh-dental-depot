# Shop stock alerts

The owner can open Notifications → Low Stock and use Open WhatsApp to review and send a message manually. Products → View low stock shows the same threshold. Training and inactive products are excluded. The notification list refreshes every 30 seconds while visible.

## Automatic delivery

1. In the Supabase SQL editor verify the target project and schema before running 09_stock_alerts.sql.

```sql
select column_name,data_type from information_schema.columns
where table_schema='public' and table_name='products' and column_name in ('id','name','sku','stock','status');
select name,installed_version from pg_available_extensions where name in ('pg_cron','http','supabase_vault');
select count(*) from public.products where stock<5 and status<>'inactive';
```

2. Confirm pg_cron, Vault and HTTP are available with HTTP in extensions. Run [the migration](../Backend/supabase/09_stock_alerts.sql) as database owner. It queues existing low products too. It does not send until configured.
3. Set up the WhatsApp Business sender with Meta and get a template approved with three positional body parameters, for example

> Darsh Dental Depot stock alert. {{1}} (SKU {{2}}) has {{3}} units left. Please check inventory.

4. In Supabase Vault create a secret named `ddd_stock_whatsapp` containing JSON like the following. Replace the placeholders with the sender phone number ID, supported API version, token and exact approved template name and language. The recipient is the owner's WhatsApp number. Keep the token out of chat, SQL history and client code.

```json
{"sender":"PHONE_NUMBER_ID","recipient":"919727076119","version":"v23.0","token":"ACCESS_TOKEN","template":"ddd_low_stock","language":"en_US"}
```

5. Verify the first real alert with the owner. Check status using `select * from depot_alerts.queue;`. One product is processed per minute. Accepted means Meta returned a message ID. Confirm receipt separately. HTTP 429 and 5xx responses retry up to four times. Review ambiguous failures before retrying to avoid duplicates. Once verified undelivered and corrected, reset only that episode with `update depot_alerts.queue set state='pending', attempts=0, due_at=now() where episode='EPISODE_UUID' and state='review';`.

Restocking to 5 or above, disabling or deleting a product clears its queue entry. A new drop below 5 starts a new episode. Pause the job with `select cron.unschedule('ddd-low-stock');` and rerun the migration to resume.
