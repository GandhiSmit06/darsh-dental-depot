const { PGlite } = require("@electric-sql/pglite"),
  fs = require("fs"),
  assert = require("assert/strict");
(async () => {
  const db = new PGlite();
  const a = "10000000-0000-0000-0000-000000000000",
    b = "20000000-0000-0000-0000-000000000000";
  await db.exec(
    `create role authenticated;create role anon;create schema auth;create function auth.uid() returns uuid language sql as $$select current_setting('test.id')::uuid$$;grant usage on schema auth to authenticated;create table profiles(id uuid primary key,is_active boolean,role text);grant select on profiles to authenticated;insert into profiles values('${a}',true,'doctor'),('${b}',true,'shop_owner');create table orders(user_id uuid,updated_at timestamptz,created_at timestamptz);create table depot_messages(sender_id uuid,doctor_id uuid,read_at timestamptz,created_at timestamptz);create table products(id uuid,status text,stock int,expiry_date date,updated_at timestamptz);create table product_requests(doctor_id uuid,product_id uuid,quantity integer,status text,created_at timestamptz,updated_at timestamptz);`,
  );
  await db.exec(fs.readFileSync(__dirname + "/optional.sql", "utf8"));
  for (const id of [a, b])
    await db.exec(
      `set role authenticated;set test.id='${id}'; insert into ddd_push(endpoint,subscription)values('https://fcm.googleapis.com/test/${id}','{"endpoint":"https://fcm.googleapis.com/test/${id}","keys":{"p256dh":"test","auth":"test"}}');`,
    );
  await db.exec(
    `set test.id='${a}'; insert into ddd_saved(owner_id,kind,items)values('${a}','cart','[{}]');`,
  );
  await assert.rejects(
    db.exec(`insert into ddd_saved(owner_id,kind,items)values('${b}','cart','[{}]')`),
  );
  assert.equal((await db.query("select * from ddd_saved")).rows.length, 1);
  await db.exec(`set test.id='${b}'`);
  assert.equal((await db.query("select * from ddd_saved")).rows.length, 0);
  assert.equal((await db.query("select * from ddd_push")).rows.length, 1);
  await db.exec("reset role");
  const poll = async () =>
    (await db.query(fs.readFileSync(__dirname + "/events.sql", "utf8"))).rows
      .filter((r) => r.notify)
      .map((r) => r.endpoint.slice(-36))
      .sort();
  assert.deepEqual(await poll(), []);
  await db.exec("insert into products values(gen_random_uuid(),'active',3,current_date+7,now())");
  assert.deepEqual(await poll(), [b]);
  await db.exec(`insert into orders values('${a}',now(),now())`);
  assert.deepEqual(await poll(), [a, b]);
  console.log("isolated PostgreSQL: account isolation, ownership, push routing passed");
  await db.close();
})();
