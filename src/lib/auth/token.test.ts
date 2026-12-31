import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  createOrderToken,
  createStaffToken,
  isCorrectPassword,
  safeNextPath,
  verifyOrderToken,
  verifyStaffToken,
} from "./token";

describe("staff access", () => {
  beforeEach(() => {
    process.env.APP_PASSWORD = "test-only-value";
  });

  it("accepts only the configured password", () => {
    assert.equal(isCorrectPassword("test-only-value"), true);
    assert.equal(isCorrectPassword("other"), false);
    assert.equal(isCorrectPassword(undefined), false);
  });

  it("stays locked when no password is configured", () => {
    const token = createStaffToken()!;
    delete process.env.APP_PASSWORD;
    assert.equal(isCorrectPassword(""), false);
    assert.equal(createStaffToken(), null);
    assert.equal(verifyStaffToken(token), false);
  });

  it("rejects expired, tampered and old-password tokens", () => {
    const token = createStaffToken(1000)!;
    assert.equal(verifyStaffToken(token, 2000), true);
    assert.equal(verifyStaffToken(token, Date.now()), false);
    assert.equal(verifyStaffToken(`9${token}`, 2000), false);
    process.env.APP_PASSWORD = "changed";
    assert.equal(verifyStaffToken(token, 2000), false);
  });

  it("limits an order token to that order", () => {
    const token = createOrderToken("7")!;
    assert.equal(verifyOrderToken("7", token), true);
    assert.equal(verifyOrderToken("8", token), false);
    assert.equal(verifyStaffToken(token), false);
  });

  it("only returns to pages on this site", () => {
    assert.equal(safeNextPath("/return/5"), "/return/5");
    for (const bad of ["https://x.com", "//x.com", "/\\x.com", null]) {
      assert.equal(safeNextPath(bad), "/search");
    }
  });
});
