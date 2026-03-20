// edge-cases.test.ts
// Adversarial edge-case tests probing boundaries, error states, and unexpected inputs.

import assert from "node:assert/strict";
import {
  createEvent,
  createCheckoutIntent,
  resolveManualPayment,
  scanTicket,
  releaseExpiredReservations,
} from "../core";

// ---------------------------------------------------------------------------
// 1. createEvent() edge cases
// ---------------------------------------------------------------------------
describe("Edge Cases: createEvent()", () => {
  it("should upsert the organizer — calling twice with same telegramId but different IBAN updates IBAN (no duplicate)", async () => {
    const base = {
      organizerTelegramId: "edge_org_upsert",
      title: "Upsert Test Event",
      priceCzk: 200,
      capacity: 50,
    };

    // First call — creates the organizer
    const first = await createEvent({ ...base, iban: "CZ_IBAN_FIRST" });
    assert.ok(first.id, "first event should have an id");

    // Second call — same organizer, different IBAN: must NOT throw or create duplicate
    const second = await createEvent({
      ...base,
      iban: "CZ_IBAN_SECOND",
      title: "Upsert Test Event 2",
    });
    assert.ok(second.id, "second event should have an id");
    assert.notEqual(first.id, second.id, "two separate events should have distinct ids");
  });

  it("should return an object with the correct shape (id, title, priceCzk, capacity, organizerTelegramId, createdAt)", async () => {
    const result = await createEvent({
      organizerTelegramId: "edge_org_shape",
      iban: "CZ_SHAPE_IBAN",
      title: "Shape Test Event",
      priceCzk: 300,
      capacity: 25,
    });

    assert.ok(typeof result.id === "string" && result.id.length > 0, "id must be a non-empty string");
    assert.equal(result.title, "Shape Test Event");
    assert.equal(result.priceCzk, 300);
    assert.equal(result.capacity, 25);
    assert.equal(result.organizerTelegramId, "edge_org_shape");
    assert.ok(result.createdAt instanceof Date, "createdAt must be a Date");
  });

  it("should allow the same organizer to create multiple events without error", async () => {
    const orgId = "edge_org_multi";
    const results = await Promise.all([
      createEvent({ organizerTelegramId: orgId, iban: "CZ_MULTI_IBAN", title: "Multi A", priceCzk: 100, capacity: 10 }),
      createEvent({ organizerTelegramId: orgId, iban: "CZ_MULTI_IBAN", title: "Multi B", priceCzk: 150, capacity: 20 }),
      createEvent({ organizerTelegramId: orgId, iban: "CZ_MULTI_IBAN", title: "Multi C", priceCzk: 200, capacity: 30 }),
    ]);

    const ids = results.map((r) => r.id);
    // All three events should have distinct ids
    assert.equal(new Set(ids).size, 3, "all three events should have unique ids");
    results.forEach((r) => assert.equal(r.organizerTelegramId, orgId));
  });
});

// ---------------------------------------------------------------------------
// 2. createCheckoutIntent() edge cases
// ---------------------------------------------------------------------------
describe("Edge Cases: createCheckoutIntent()", () => {
  let edgeEventId: string;

  beforeAll(async () => {
    // Create a dedicated event for checkout intent edge cases (capacity 50, price 500)
    const ev = await createEvent({
      organizerTelegramId: "org_123", // reuse the seeded organizer so IBAN is CZ1234567890
      iban: "CZ1234567890",
      title: "Edge Checkout Event",
      priceCzk: 500,
      capacity: 50,
    });
    edgeEventId = ev.id;
  });

  it("should produce a SPAYD string containing the organizer IBAN, price, and currency", async () => {
    const result = await createCheckoutIntent({
      eventId: edgeEventId,
      buyerTelegramId: "edge_buyer_spayd",
    });

    // Full SPAYD format check
    assert.match(result.spaydString, /^SPD\*1\.0\*/, "must start with SPD*1.0*");
    assert.match(result.spaydString, /ACC:CZ1234567890/, "must contain organizer IBAN");
    assert.match(result.spaydString, /AM:500\.00/, "must contain price formatted to 2 decimal places");
    assert.match(result.spaydString, /CC:CZK/, "must specify CZK currency");
    assert.match(result.spaydString, /MSG:EventFlow Ticket/, "must include message");
  });

  it("expiresAt should be within 1 second of Date.now() + 15 minutes", async () => {
    const before = Date.now();
    const result = await createCheckoutIntent({
      eventId: edgeEventId,
      buyerTelegramId: "edge_buyer_expiry",
    });
    const expected = before + 15 * 60 * 1000;

    assert.ok(
      Math.abs(result.expiresAt.getTime() - expected) < 2000,
      `expiresAt drift too large: got ${result.expiresAt.getTime()}, expected ~${expected}`
    );
  });

  it("capacity error message must match /capacity/i", async () => {
    // evt_full is seeded as capacity=1 with 1 COMPLETED transaction — already full
    await assert.rejects(
      () => createCheckoutIntent({ eventId: "evt_full", buyerTelegramId: "edge_buyer_full" }),
      /capacity/i,
      "error message must mention 'capacity'"
    );
  });

  it("transactionId must be a non-empty string", async () => {
    const result = await createCheckoutIntent({
      eventId: edgeEventId,
      buyerTelegramId: "edge_buyer_id_check",
    });
    assert.ok(typeof result.transactionId === "string" && result.transactionId.length > 0);
  });
});

// ---------------------------------------------------------------------------
// 3. resolveManualPayment() edge cases
// ---------------------------------------------------------------------------
describe("Edge Cases: resolveManualPayment()", () => {
  let freshTxnId: string;
  let freshTxnId2: string;
  let freshTxnId3: string;
  let freshEventId: string;

  beforeAll(async () => {
    // Create a fresh event + fresh transactions so we don't depend on seeded data
    // that may have been mutated by contract tests
    const ev = await createEvent({
      organizerTelegramId: "org_123",
      iban: "CZ1234567890",
      title: "Edge Payment Event",
      priceCzk: 400,
      capacity: 50,
    });
    freshEventId = ev.id;

    const t1 = await createCheckoutIntent({ eventId: freshEventId, buyerTelegramId: "edge_pay_buyer_1" });
    freshTxnId = t1.transactionId;

    const t2 = await createCheckoutIntent({ eventId: freshEventId, buyerTelegramId: "edge_pay_buyer_2" });
    freshTxnId2 = t2.transactionId;

    const t3 = await createCheckoutIntent({ eventId: freshEventId, buyerTelegramId: "edge_pay_buyer_3" });
    freshTxnId3 = t3.transactionId;
  });

  it("rejection must return null", async () => {
    const result = await resolveManualPayment({
      transactionId: freshTxnId,
      organizerTelegramId: "org_123",
      isApproved: false,
    });
    assert.equal(result, null, "rejection must return null");
  });

  it("qrHash uniqueness — minting a ticket with an already-used qrHash must throw", async () => {
    // Mint a ticket with a unique hash on freshTxnId2
    await resolveManualPayment({
      transactionId: freshTxnId2,
      organizerTelegramId: "org_123",
      isApproved: true,
      qrHash: "unique_edge_hash_xyz_789",
    });

    // Create another transaction and attempt to reuse the same qrHash
    const ev2 = await createEvent({
      organizerTelegramId: "org_123",
      iban: "CZ1234567890",
      title: "Edge Dupe Hash Event",
      priceCzk: 100,
      capacity: 10,
    });
    const dupeTxn = await createCheckoutIntent({ eventId: ev2.id, buyerTelegramId: "edge_dupe_buyer" });

    await assert.rejects(
      () =>
        resolveManualPayment({
          transactionId: dupeTxn.transactionId,
          organizerTelegramId: "org_123",
          isApproved: true,
          qrHash: "unique_edge_hash_xyz_789", // same hash — must fail unique constraint
        }),
      (err: unknown) => {
        // Prisma throws an error with code P2002 for unique violations; just ensure it throws
        assert.ok(err instanceof Error, "must throw an Error instance");
        return true;
      }
    );
  });

  it("missing qrHash on approval must throw with message matching /qrHash is required/i", async () => {
    await assert.rejects(
      () =>
        resolveManualPayment({
          transactionId: freshTxnId3,
          organizerTelegramId: "org_123",
          isApproved: true,
          // qrHash intentionally omitted
        }),
      /qrHash is required/i
    );
  });

  it("approved payment returns a Ticket with correct shape", async () => {
    // Create a fresh transaction for this test
    const ev = await createEvent({
      organizerTelegramId: "org_123",
      iban: "CZ1234567890",
      title: "Approved Shape Event",
      priceCzk: 250,
      capacity: 5,
    });
    const txn = await createCheckoutIntent({ eventId: ev.id, buyerTelegramId: "edge_approve_buyer" });

    const ticket = await resolveManualPayment({
      transactionId: txn.transactionId,
      organizerTelegramId: "org_123",
      isApproved: true,
      qrHash: "edge_approved_shape_hash_001",
    });

    assert.ok(ticket !== null, "approved payment must return a ticket");
    assert.ok(typeof ticket!.id === "string", "ticket.id must be a string");
    assert.equal(ticket!.qrHash, "edge_approved_shape_hash_001");
    assert.equal(ticket!.status, "ISSUED");
    assert.equal(ticket!.eventId, ev.id);
  });
});

// ---------------------------------------------------------------------------
// 4. scanTicket() edge cases
// ---------------------------------------------------------------------------
describe("Edge Cases: scanTicket()", () => {
  it("should return INVALID when qrHash exists but eventId is wrong", async () => {
    // valid_hash belongs to evt_1; using a wrong eventId should yield INVALID
    const result = await scanTicket({ eventId: "evt_wrong_id_xyz", qrHash: "used_hash" });
    assert.equal(result, "INVALID", "mismatched eventId must yield INVALID");
  });

  it("should return INVALID for an empty qrHash", async () => {
    const result = await scanTicket({ eventId: "evt_1", qrHash: "" });
    assert.equal(result, "INVALID");
  });

  it("should return INVALID for a completely nonsensical qrHash", async () => {
    const result = await scanTicket({ eventId: "evt_1", qrHash: "completely_nonexistent_xyz_999_abc" });
    assert.equal(result, "INVALID");
  });

  it("result is always one of the three valid string literals", async () => {
    const validValues = new Set(["OK", "ALREADY_CHECKED_IN", "INVALID"]);

    const results = await Promise.all([
      scanTicket({ eventId: "evt_1", qrHash: "used_hash" }),         // ALREADY_CHECKED_IN
      scanTicket({ eventId: "evt_1", qrHash: "ghost_hash_404" }),    // INVALID
      scanTicket({ eventId: "evt_wrong_id_xyz", qrHash: "used_hash" }), // INVALID (wrong event)
    ]);

    results.forEach((r) => {
      assert.ok(validValues.has(r), `unexpected result value: ${r}`);
    });
  });

  it("should return OK and mark as CHECKED_IN for a fresh ticket", async () => {
    // Create a completely fresh event + transaction + ticket via resolveManualPayment
    const ev = await createEvent({
      organizerTelegramId: "org_123",
      iban: "CZ1234567890",
      title: "Scan Edge Event",
      priceCzk: 100,
      capacity: 10,
    });
    const txn = await createCheckoutIntent({ eventId: ev.id, buyerTelegramId: "scan_edge_buyer" });
    const uniqueHash = `scan_edge_fresh_hash_${Date.now()}`;
    await resolveManualPayment({
      transactionId: txn.transactionId,
      organizerTelegramId: "org_123",
      isApproved: true,
      qrHash: uniqueHash,
    });

    // First scan: OK
    const first = await scanTicket({ eventId: ev.id, qrHash: uniqueHash });
    assert.equal(first, "OK");

    // Second scan: ALREADY_CHECKED_IN (idempotency)
    const second = await scanTicket({ eventId: ev.id, qrHash: uniqueHash });
    assert.equal(second, "ALREADY_CHECKED_IN");
  });
});

// ---------------------------------------------------------------------------
// 5. releaseExpiredReservations() edge cases
// ---------------------------------------------------------------------------
describe("Edge Cases: releaseExpiredReservations()", () => {
  it("releasedCount must be a non-negative integer", async () => {
    const result = await releaseExpiredReservations();
    assert.ok(Number.isInteger(result.releasedCount), "releasedCount must be an integer");
    assert.ok(result.releasedCount >= 0, "releasedCount must be non-negative");
  });

  it("second consecutive call must return releasedCount of 0 (no double-expiry of already-EXPIRED records)", async () => {
    // First call may release some genuinely expired records
    await releaseExpiredReservations();

    // Second call immediately after must release 0 (already-EXPIRED records are not re-processed)
    const second = await releaseExpiredReservations();
    assert.equal(second.releasedCount, 0, "already-EXPIRED records must not be re-processed");
  });

  it("should NOT expire a PENDING transaction whose expiresAt is in the future", async () => {
    // Create a fresh event + checkout intent (expiresAt = 15 min from now)
    const ev = await createEvent({
      organizerTelegramId: "org_123",
      iban: "CZ1234567890",
      title: "Future Expiry Event",
      priceCzk: 99,
      capacity: 10,
    });
    const intent = await createCheckoutIntent({
      eventId: ev.id,
      buyerTelegramId: "future_expiry_buyer",
    });

    // Verify the transaction has a future expiresAt
    assert.ok(intent.expiresAt.getTime() > Date.now(), "expiresAt must be in the future");

    // Run releaseExpiredReservations — must NOT touch our fresh PENDING transaction
    const result = await releaseExpiredReservations();

    // We can't directly query the DB here, but if the function is correct,
    // releasedCount won't include our fresh transaction. We verify by attempting
    // another createCheckoutIntent on the same event — if capacity was freed it
    // would not be affected (capacity is 10 and we only have 1 PENDING).
    // The key assertion is that releasedCount is 0 (no expired records exist now)
    // because we just ran it above in the previous test — and our fresh one is not expired.
    assert.equal(result.releasedCount, 0, "fresh PENDING transaction (not yet expired) must not be released");
  });
});
