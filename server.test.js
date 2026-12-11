const test = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("./server");

async function startTestServer(t) {
  const transactions = new Map();
  const server = createServer({ transactions });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return {
    transactions,
    url: `http://127.0.0.1:${server.address().port}`
  };
}

test("rejects fractional amounts before contacting a payment provider", async t => {
  const { transactions, url } = await startTestServer(t);
  const response = await fetch(`${url}/api/payments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider: "mtn", amount: 1250.5, phone: "0772123456" })
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.match(body.error, /whole number/);
  assert.equal(transactions.size, 0);
});

test("rejects unknown payment providers", async t => {
  const { transactions, url } = await startTestServer(t);
  const response = await fetch(`${url}/api/payments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider: "unknown", amount: 1000, phone: "0772123456" })
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.match(body.error, /MTN MoMo or Airtel Money/);
  assert.equal(transactions.size, 0);
});

test("creates a pending mobile money payment and confirms it", async t => {
  const transactions = new Map();
  let checkedReference = "";
  let checkedProvider = "";
  const server = createServer({
    transactions,
    persist: async () => {},
    createPayment: async (provider, request) => {
      assert.equal(provider, "mtn");
      assert.equal(request.amount, 2500);
      assert.equal(request.phone, "256772123456");
      return "mtn-transaction-id";
    },
    checkPayment: async (provider, reference) => {
      checkedProvider = provider;
      checkedReference = reference;
      return "paid";
    }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;

  const createResponse = await fetch(`${url}/api/payments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider: "mtn", amount: 2500, phone: "0772 123456" })
  });
  const payment = await createResponse.json();

  assert.equal(createResponse.status, 201);
  assert.equal(payment.provider, "mtn");
  assert.equal(payment.status, "pending");

  const statusResponse = await fetch(`${url}/api/payments/${payment.reference}`);
  const confirmed = await statusResponse.json();

  assert.equal(statusResponse.status, 200);
  assert.equal(confirmed.status, "paid");
  assert.equal(checkedProvider, "mtn");
  assert.equal(checkedReference, "mtn-transaction-id");
});
