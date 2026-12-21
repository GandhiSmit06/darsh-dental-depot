import assert from "node:assert/strict";
import { test } from "node:test";
import { fresh, tripSignals } from "../src/lib/delivery/tripSignals.ts";

const fix = (time) => ({ lat: 0, lng: 0, accuracy: 187, time });

test("the doctor's clock need not match the phone's GPS clock", () => {
  for (const difference of [9000, -180000, 90000, 0]) {
    const clinic = tripSignals();
    const { ticket, sent } = clinic.outgoing("request");
    const remote = sent + difference;
    const reply = {
      type: "fix",
      sent: remote,
      replyTo: ticket,
      ticket: crypto.randomUUID(),
      fix: fix(remote - 3000),
    };
    const accepted = clinic.incoming(reply, sent + 600);
    assert.equal(accepted.fix.time, sent - 3000);
    assert.equal(accepted.fix.accuracy, 187);
    assert.equal(fresh(accepted.fix, sent + 42000), false);
    assert.equal(clinic.incoming(reply, sent + 700), undefined);
  }
});

test("large clock differences require a recent greeting before the driver sends GPS", () => {
  const driver = tripSignals(),
    doctor = tripSignals();
  const greeting = driver.outgoing("ready");
  const now = greeting.sent;
  doctor.incoming(greeting, now + 90000);
  const request = { ...doctor.outgoing("request"), sent: now + 90000 };
  assert.equal(driver.incoming({ ...request, replyTo: undefined }, now + 200), undefined);
  assert.ok(driver.incoming(request, now + 200));
  assert.equal(driver.incoming(request, now + 30000), undefined);
});

test("only a matching, recent clinic receipt confirms a position", () => {
  const driver = tripSignals(),
    doctor = tripSignals(),
    other = tripSignals();
  const request = doctor.outgoing("request");
  const packet = driver.outgoing("fix", fix(Date.now()), request.ticket);
  assert.equal(other.incoming(packet), undefined);
  const accepted = doctor.incoming(packet);
  const receipt = doctor.outgoing("received", undefined, accepted.ticket);
  assert.equal(driver.incoming({ ...receipt, replyTo: request.ticket }), undefined);
  assert.ok(driver.incoming(receipt));
  assert.equal(driver.incoming(receipt), undefined);
  const next = driver.outgoing("fix", fix(Date.now()), request.ticket);
  assert.equal(driver.incoming({ ...receipt, replyTo: next.ticket }, next.sent + 26000), undefined);
});

test("old, inaccurate, invalid and delayed coordinates cannot become live", () => {
  const doctor = tripSignals();
  const { sent, ticket } = doctor.outgoing("request");
  const packet = { type: "fix", sent, replyTo: ticket };
  for (const position of [
    fix(sent - 45000),
    fix(sent + 6000),
    { ...fix(sent), lat: 999 },
    { ...fix(sent), accuracy: 501 },
    { ...fix(sent), lng: NaN },
  ]) {
    assert.equal(doctor.incoming({ ...packet, fix: position }, sent + 100), undefined);
  }
  assert.equal(doctor.incoming({ ...packet, fix: fix(sent) }, sent + 26000), undefined);
  assert.equal(doctor.incoming({ ...packet, fix: fix(sent - 44000) }, sent + 1500), undefined);
});

test("late replies after stopping cannot restore a map", () => {
  for (const type of ["stop", "end"]) {
    const doctor = tripSignals();
    const { sent, ticket } = doctor.outgoing("request");
    assert.ok(doctor.incoming({ type, sent }));
    assert.equal(
      doctor.incoming({ type: "fix", sent, fix: fix(sent), replyTo: ticket }),
      undefined,
    );
  }
});
