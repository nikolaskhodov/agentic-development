import { mathOperation } from "../../core";
describe("Core protocol", () => {
  it("should work", () => {
    expect(mathOperation(1, 2)).toBe(3);
  });
});
