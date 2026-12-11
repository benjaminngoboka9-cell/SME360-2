const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const {
  PaymentGatewayError,
  checkProviderPayment,
  createProviderPayment,
  normalizeUgandanPhone
} = require("./payment-gateways");

const ROOT = __dirname;
const PAYMENT_FILE = path.resolve(
  ROOT,
  process.env.PAYMENT_DATA_FILE || "database/payment-transactions.json"
);
const MAX_BODY_BYTES = 8192;
const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function publicPayment(payment) {
  return {
    reference: payment.reference,
    provider: payment.provider,
    amount: payment.amount,
    status: payment.status,
    message: payment.message
  };
}

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(data));
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", chunk => {
      body += chunk;
      if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
        reject(new PaymentGatewayError("Payment request is too large.", 413));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new PaymentGatewayError("Payment request must contain valid JSON.", 400));
      }
    });
    request.on("error", reject);
  });
}

function createServer({
  transactions,
  persist,
  createPayment = createProviderPayment,
  checkPayment = checkProviderPayment
} = {}) {
  const paymentTransactions = transactions || new Map();
  const saveTransactions = persist || (async () => {});

  return http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");

    try {
      if (url.pathname === "/api/payments" && request.method === "POST") {
        const body = await readJsonBody(request);
        const provider = String(body.provider || "").toLowerCase();
        const amount = Number(body.amount);
        if (!["mtn", "airtel"].includes(provider)) {
          throw new PaymentGatewayError("Choose MTN MoMo or Airtel Money.", 400);
        }
        if (!Number.isSafeInteger(amount) || amount <= 0) {
          throw new PaymentGatewayError("Payment amount must be a positive whole number of Ugandan shillings.", 400);
        }

        const phone = normalizeUgandanPhone(body.phone);
        const reference = randomUUID();
        const payment = {
          reference,
          provider,
          providerTransactionId: reference,
          amount,
          status: "pending",
          message: "Waiting for payment approval on the phone.",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        paymentTransactions.set(reference, payment);
        await saveTransactions();

        try {
          payment.providerTransactionId = await createPayment(provider, {
            amount,
            phone,
            reference
          });
          payment.message = "Approve the payment request on the phone.";
          payment.updatedAt = new Date().toISOString();
          await saveTransactions();
          sendJson(response, 201, publicPayment(payment));
        } catch (error) {
          if (error instanceof PaymentGatewayError && error.statusCode !== 502) {
            payment.status = "failed";
            payment.message = error.message;
            payment.updatedAt = new Date().toISOString();
            await saveTransactions();
            throw error;
          }

          payment.message = "The provider response was unclear. Checking the transaction status before recording the sale.";
          payment.updatedAt = new Date().toISOString();
          await saveTransactions();
          sendJson(response, 202, publicPayment(payment));
        }
        return;
      }

      const paymentMatch = url.pathname.match(/^\/api\/payments\/([0-9a-f-]+)$/i);
      if (paymentMatch && request.method === "GET") {
        const reference = paymentMatch[1];
        const payment = paymentTransactions.get(reference);
        if (!payment) {
          sendJson(response, 404, { error: "Payment reference was not found." });
          return;
        }

        if (payment.status === "pending") {
          payment.status = await checkPayment(payment.provider, payment.providerTransactionId);
          payment.message = payment.status === "paid"
            ? "Payment confirmed by the provider."
            : payment.status === "failed"
              ? "The provider did not complete the payment."
              : "Waiting for payment approval on the phone.";
          payment.updatedAt = new Date().toISOString();
          if (payment.status !== "pending") await saveTransactions();
        }
        sendJson(response, 200, publicPayment(payment));
        return;
      }

      if (url.pathname.startsWith("/api/")) {
        sendJson(response, 404, { error: "API route was not found." });
        return;
      }

      if (request.method !== "GET" && request.method !== "HEAD") {
        response.writeHead(405, { Allow: "GET, HEAD" });
        response.end();
        return;
      }

      let requestedPath;
      try {
        requestedPath = decodeURIComponent(url.pathname);
      } catch {
        response.writeHead(400);
        response.end();
        return;
      }
      if (requestedPath === "/") requestedPath = "/index.html";
      const filePath = path.resolve(ROOT, `.${requestedPath}`);
      if (!filePath.startsWith(`${ROOT}${path.sep}`)) {
        response.writeHead(403);
        response.end();
        return;
      }

      const extension = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[extension];
      if (!contentType || path.basename(filePath).startsWith(".")) {
        response.writeHead(404);
        response.end();
        return;
      }

      const contents = await fs.readFile(filePath);
      response.writeHead(200, {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      });
      response.end(request.method === "HEAD" ? undefined : contents);
    } catch (error) {
      if (response.headersSent || response.destroyed) return;
      if (error instanceof PaymentGatewayError) {
        sendJson(response, error.statusCode, { error: error.message });
        return;
      }
      console.error("Request failed:", error.message);
      sendJson(response, 500, { error: "The request could not be completed." });
    }
  });
}

async function loadTransactions() {
  try {
    const contents = await fs.readFile(PAYMENT_FILE, "utf8");
    const records = JSON.parse(contents);
    if (!Array.isArray(records)) throw new Error("Payment transaction file must contain an array.");
    return new Map(records.map(payment => [payment.reference, payment]));
  } catch (error) {
    if (error.code === "ENOENT") return new Map();
    throw error;
  }
}

function createPersistence(transactions) {
  let writeQueue = Promise.resolve();
  return function persistTransactions() {
    const content = JSON.stringify([...transactions.values()], null, 2);
    const write = writeQueue.then(async () => {
      await fs.mkdir(path.dirname(PAYMENT_FILE), { recursive: true });
      const temporaryPath = `${PAYMENT_FILE}.${process.pid}.tmp`;
      await fs.writeFile(temporaryPath, content, { mode: 0o600 });
      await fs.rename(temporaryPath, PAYMENT_FILE);
    });
    writeQueue = write.catch(() => {});
    return write;
  };
}

async function startServer() {
  const transactions = await loadTransactions();
  const server = createServer({
    transactions,
    persist: createPersistence(transactions)
  });
  const port = Number(process.env.PAYMENT_PORT || 3000);
  server.listen(port, "127.0.0.1", () => {
    console.log(`SME360 test server running at http://127.0.0.1:${port}`);
  });
}

if (require.main === module) {
  startServer().catch(error => {
    console.error("Could not start SME360 server:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { createServer };
