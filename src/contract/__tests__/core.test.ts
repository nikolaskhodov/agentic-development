// core.test.ts
import assert from "node:assert/strict";
import {
  createEvent,
  createCheckoutIntent,
  resolveManualPayment,
  scanTicket,
  releaseExpiredReservations,
} from "../../core";

describe("EventFlow MVP Core Contracts", () => {
  describe("1. createEvent()", () => {
    it("should create an event and return the event object", async () => {
      // Setup
      const payload = {
        organizerTelegramId: "org_123",
        iban: "CZ1234567890",
        title: "Prague Tech Meetup",
        priceCzk: 500,
        capacity: 100,
      };

      // Execution (Expected to pass once implemented)
      const result = await createEvent(payload);

      // Assertions the agent must satisfy:
      assert.ok(result.id);
      assert.equal(result.capacity, 100);
      assert.equal(result.organizerTelegramId, "org_123");
    });
  });

  describe("2. createCheckoutIntent()", () => {
    it("should reserve a ticket, return a transaction ID, and generate a SPAYD string", async () => {
      const payload = {
        eventId: "evt_1",
        buyerTelegramId: "buyer_999",
      };

      const result = await createCheckoutIntent(payload);

      // Agent must ensure:
      assert.ok(result.transactionId);
      assert.match(result.spaydString, /^SPD\*/); // Basic check for SPAYD format

      // Expiry must be exactly 15 minutes from creation
      const expectedExpiry = Date.now() + 15 * 60 * 1000;
      assert.ok(Math.abs(result.expiresAt.getTime() - expectedExpiry) < 1000);
    });

    it("should throw an error if the event capacity is exceeded", async () => {
      // Agent must implement a check that throws an error (e.g., CapacityExceededError)
      await assert.rejects(
        () =>
          createCheckoutIntent({
            eventId: "evt_full",
            buyerTelegramId: "buyer_888",
          }),
        /capacity/i,
      );
    });
  });

  describe("3. resolveManualPayment()", () => {
    it("should reject payment, free capacity, and return null if isApproved is false", async () => {
      const payload = {
        transactionId: "txn_1",
        organizerTelegramId: "org_123",
        isApproved: false,
      };

      // const result = await resolveManualPayment(payload);

      // Agent must ensure:
      assert.equal(result, null);
      // And in DB: transaction status must be 'REJECTED'
    });

    it("should approve payment, mint a ticket with the provided hash, and update ledger", async () => {
      const payload = {
        transactionId: "txn_2",
        organizerTelegramId: "org_123",
        isApproved: true,
        qrHash: "coord_generated_hash_abc123",
      };

      // const result = await resolveManualPayment(payload);

      // Agent must ensure:
      assert.ok(result);
      assert.equal(result?.qrHash, "coord_generated_hash_abc123");
      assert.equal(result?.status, "ISSUED");
      // And in DB: Ledger for org_123 must increase by (price * 0.05) + 12 CZK
    });

    it("should throw an error if approved but no qrHash is provided by the coordinator", async () => {
      const payload = {
        transactionId: "txn_3",
        organizerTelegramId: "org_123",
        isApproved: true,
        // missing qrHash
      };

      await assert.rejects(
        () => resolveManualPayment(payload),
        /qrHash is required/i,
      );
    });
  });

  describe("4. scanTicket()", () => {
    it("should return OK for a valid, unused ticket and mark it as CHECKED_IN", async () => {
      const result = await scanTicket({
        eventId: "evt_1",
        qrHash: "valid_hash",
      });
      assert.equal(result, "OK");
    });

    it("should return ALREADY_CHECKED_IN for a previously scanned ticket", async () => {
      const result = await scanTicket({
        eventId: "evt_1",
        qrHash: "used_hash",
      });
      assert.equal(result, "ALREADY_CHECKED_IN");
    });

    it("should return INVALID for a non-existent hash", async () => {
      const result = await scanTicket({
        eventId: "evt_1",
        qrHash: "fake_hash",
      });
      assert.equal(result, "INVALID");
    });
  });

  describe("5. releaseExpiredReservations()", () => {
    it("should update PENDING transactions past their expiresAt to EXPIRED", async () => {
      const result = await releaseExpiredReservations();
      assert.ok(typeof result.releasedCount === "number");
    });
  });
});
