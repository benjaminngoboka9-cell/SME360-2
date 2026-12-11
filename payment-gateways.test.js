const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeProviderStatus,
  normalizeUgandanPhone
} = require("./payment-gateways");

test("normalizes Ugandan local and international mobile numbers", () => {
  assert.equal(normalizeUgandanPhone("0772 123456"), "256772123456");
  assert.equal(normalizeUgandanPhone("+256 772 123456"), "256772123456");
});

test("rejects phone numbers outside Uganda mobile format", () => {
  assert.throws(() => normalizeUgandanPhone("0700 12345"), /valid Uganda mobile number/);
});

test("normalizes provider payment outcomes", () => {
  assert.equal(normalizeProviderStatus("mtn", "SUCCESSFUL"), "paid");
  assert.equal(normalizeProviderStatus("airtel", "TS"), "paid");
  assert.equal(normalizeProviderStatus("airtel", "TF"), "failed");
  assert.equal(normalizeProviderStatus("mtn", "PENDING"), "pending");
});
