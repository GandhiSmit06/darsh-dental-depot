// Schedule as a single job. No customer data in notifications, URLs or logs.
import pg from "pg";
import push from "web-push";
import fs from "node:fs";
const { DDD_DB_URL, VAPID_CONTACT, VAPID_PUBLIC, VAPID_PRIVATE } = process.env;
if (!DDD_DB_URL) throw Error("Missing server DB configuration");
push.setVapidDetails(VAPID_CONTACT, VAPID_PUBLIC, VAPID_PRIVATE);
const client = new pg.Client({ connectionString: DDD_DB_URL, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  const {
    rows: [{ locked }],
  } = await client.query("select pg_try_advisory_lock(211410416) as locked");
  if (locked) {
    const { rows } = await client.query(
      fs.readFileSync(new URL("events.sql", import.meta.url), "utf8"),
    );
    for (const row of rows) {
      const { endpoint, subscription, notify } = row;
      const u = new URL(endpoint);
      if (
        u.origin + u.pathname + u.search !== endpoint ||
        u.protocol !== "https:" ||
        u.port ||
        subscription.endpoint !== endpoint ||
        !/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|web\.push\.apple\.com)$/.test(
          u.hostname,
        )
      )
        continue;
      try {
        if (notify)
          await push.sendNotification(subscription, null, {
            TTL: 600,
            timeout: 8000,
            urgency: "normal",
          });
        await client.query(
          "update public.ddd_push set checked_at=$1,expiry_day=$2 where endpoint=$3",
          [row.cutoff, row.today, endpoint],
        );
      } catch (e) {
        if ([404, 410].includes(e.statusCode))
          await client.query("delete from public.ddd_push where endpoint=$1", [endpoint]);
        else console.warn("Alert deferred", e.statusCode || "connection");
      }
    }
  }
} finally {
  await client.end();
}
