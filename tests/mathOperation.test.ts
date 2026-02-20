import { mathOperation } from "../src/core";

describe("mathOperation — edge-case tests", () => {
  // ----------------------------------------------------------------
  // Negative numbers
  // ----------------------------------------------------------------
  describe("negative numbers", () => {
    it("should return negative sum when both arguments are negative", () => {
      expect(mathOperation(-3, -4)).toBe(-7);
    });

    it("should return correct sum when first argument is negative and second is positive", () => {
      expect(mathOperation(-5, 10)).toBe(5);
    });

    it("should return correct sum when first argument is positive and second is negative", () => {
      expect(mathOperation(10, -5)).toBe(5);
    });

    it("should return zero when equal positive and negative numbers cancel out", () => {
      expect(mathOperation(-7, 7)).toBe(0);
    });

    it("should handle large negative numbers", () => {
      expect(mathOperation(-1000000, -999999)).toBe(-1999999);
    });
  });

  // ----------------------------------------------------------------
  // Zero values
  // ----------------------------------------------------------------
  describe("zero values", () => {
    it("should return the second argument unchanged when first argument is zero", () => {
      expect(mathOperation(0, 5)).toBe(5);
    });

    it("should return the first argument unchanged when second argument is zero", () => {
      expect(mathOperation(5, 0)).toBe(5);
    });

    it("should return zero when both arguments are zero", () => {
      expect(mathOperation(0, 0)).toBe(0);
    });

    it("should return negative value when zero is added to a negative number", () => {
      expect(mathOperation(0, -42)).toBe(-42);
    });
  });

  // ----------------------------------------------------------------
  // Large numbers
  // ----------------------------------------------------------------
  describe("large numbers", () => {
    it("should correctly add two large safe integers", () => {
      expect(mathOperation(1_000_000_000, 2_000_000_000)).toBe(3_000_000_000);
    });

    it("should return Number.MAX_SAFE_INTEGER + 1 when adding 1 to Number.MAX_SAFE_INTEGER - 1", () => {
      // MAX_SAFE_INTEGER - 1 + 1 = MAX_SAFE_INTEGER, which is still safe
      expect(mathOperation(Number.MAX_SAFE_INTEGER - 1, 1)).toBe(
        Number.MAX_SAFE_INTEGER
      );
    });

    it("should handle Infinity when one argument is Infinity", () => {
      expect(mathOperation(Infinity, 1)).toBe(Infinity);
    });

    it("should handle -Infinity when one argument is -Infinity", () => {
      expect(mathOperation(-Infinity, 1)).toBe(-Infinity);
    });

    it("should return NaN when adding Infinity and -Infinity", () => {
      // Infinity + (-Infinity) is NaN in IEEE 754
      expect(mathOperation(Infinity, -Infinity)).toBeNaN();
    });
  });

  // ----------------------------------------------------------------
  // Floating-point numbers
  // ----------------------------------------------------------------
  describe("floating-point numbers", () => {
    it("should correctly add two simple decimal numbers", () => {
      expect(mathOperation(1.5, 2.5)).toBe(4.0);
    });

    it("should correctly add a whole number and a decimal", () => {
      expect(mathOperation(3, 0.14)).toBeCloseTo(3.14, 10);
    });

    it("should correctly add two small fractions", () => {
      expect(mathOperation(0.1, 0.2)).toBeCloseTo(0.3, 10);
    });

    it("should correctly add negative floats", () => {
      expect(mathOperation(-1.5, -2.5)).toBe(-4.0);
    });

    it("should handle very small positive numbers close to zero", () => {
      expect(mathOperation(Number.EPSILON, 0)).toBe(Number.EPSILON);
    });
  });

  // ----------------------------------------------------------------
  // Idempotency / pure function behavior
  // ----------------------------------------------------------------
  describe("idempotency and purity", () => {
    it("should return the same result when called twice with the same arguments", () => {
      const first = mathOperation(42, 58);
      const second = mathOperation(42, 58);
      expect(first).toBe(second);
    });

    it("should not depend on call order — result is the same regardless of argument order (commutativity)", () => {
      expect(mathOperation(7, 3)).toBe(mathOperation(3, 7));
    });
  });

  // ----------------------------------------------------------------
  // NaN propagation
  // ----------------------------------------------------------------
  describe("NaN propagation", () => {
    it("should return NaN when first argument is NaN", () => {
      expect(mathOperation(NaN, 5)).toBeNaN();
    });

    it("should return NaN when second argument is NaN", () => {
      expect(mathOperation(5, NaN)).toBeNaN();
    });

    it("should return NaN when both arguments are NaN", () => {
      expect(mathOperation(NaN, NaN)).toBeNaN();
    });
  });
});