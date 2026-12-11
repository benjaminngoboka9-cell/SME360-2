const MTN_BASE_URL = "https://sandbox.momodeveloper.mtn.com";
const AIRTEL_BASE_URL = "https://openapiuat.airtel.africa";
const tokenCache = new Map();

class PaymentGatewayError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = "PaymentGatewayError";
    this.statusCode = statusCode;
  }
}

function normalizeUgandanPhone(value) {
  let phone = String(value || "").replace(/\D/g, "");
  if (phone.startsWith("0")) phone = `256${phone.slice(1)}`;
  if (!/^2567\d{8}$/.test(phone)) {
    throw new PaymentGatewayError("Enter a valid Uganda mobile number, for example 0772 123456.", 400);
  }
  return phone;
}

function normalizeProviderStatus(provider, value) {
  const status = String(value || "").trim().toUpperCase();
  if (["SUCCESSFUL", "SUCCESS", "COMPLETED", "TS"].includes(status)) return "paid";
  if (["FAILED", "FAIL", "REJECTED", "CANCELLED", "EXPIRED", "TF"].includes(status)) return "failed";
  if (provider === "mtn" && status === "PENDING") return "pending";
  if (provider === "airtel" && ["TIP", "PENDING", "IN_PROGRESS"].includes(status)) return "pending";
  return "pending";
}

function requiredEnvironment(names, providerName) {
  const missing = names.filter(name => !process.env[name]);
  if (missing.length) {
    throw new PaymentGatewayError(
      `${providerName} sandbox is not configured. Set ${missing.join(", ")} on the server.`,
      503
    );
  }
}

async function requestJson(url, options, providerName) {
  let response;
  try {
    response = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
  } catch {
    throw new PaymentGatewayError(`${providerName} sandbox could not be reached. Check the server connection and try again.`);
  }

  const text = await response.text();
  let body = {};
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      throw new PaymentGatewayError(`${providerName} sandbox returned an unreadable response.`);
    }
  }
  if (!response.ok) {
    throw new PaymentGatewayError(
      `${providerName} sandbox rejected the request (HTTP ${response.status}). Check the sandbox credentials and account setup.`,
      response.status >= 500 ? 502 : 400
    );
  }
  return body;
}

async function getMtnToken() {
  const cache = tokenCache.get("mtn");
  if (cache && cache.expiresAt > Date.now()) return cache.value;

  const keyName = "MTN_MOMO_SUBSCRIPTION_KEY";
  requiredEnvironment([keyName, "MTN_MOMO_API_USER", "MTN_MOMO_API_KEY"], "MTN MoMo");
  const credentials = Buffer.from(
    `${process.env.MTN_MOMO_API_USER}:${process.env.MTN_MOMO_API_KEY}`
  ).toString("base64");
  const body = await requestJson(`${MTN_BASE_URL}/collection/token/`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Ocp-Apim-Subscription-Key": process.env[keyName],
      "X-Target-Environment": "sandbox"
    }
  }, "MTN MoMo");
  if (!body.access_token) {
    throw new PaymentGatewayError("MTN MoMo sandbox did not return an access token.");
  }
  const expiresIn = Math.max(Number(body.expires_in) || 300, 30);
  tokenCache.set("mtn", { value: body.access_token, expiresAt: Date.now() + (expiresIn - 15) * 1000 });
  return body.access_token;
}

async function getAirtelToken() {
  const cache = tokenCache.get("airtel");
  if (cache && cache.expiresAt > Date.now()) return cache.value;

  requiredEnvironment(["AIRTEL_CLIENT_ID", "AIRTEL_CLIENT_SECRET"], "Airtel Money");
  const body = await requestJson(`${AIRTEL_BASE_URL}/auth/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.AIRTEL_CLIENT_ID,
      client_secret: process.env.AIRTEL_CLIENT_SECRET,
      grant_type: "client_credentials"
    })
  }, "Airtel Money");
  if (!body.access_token) {
    throw new PaymentGatewayError("Airtel Money sandbox did not return an access token.");
  }
  const expiresIn = Math.max(Number(body.expires_in) || 300, 30);
  tokenCache.set("airtel", { value: body.access_token, expiresAt: Date.now() + (expiresIn - 15) * 1000 });
  return body.access_token;
}

async function createMtnPayment({ amount, phone, reference }) {
  const token = await getMtnToken();
  await requestJson(`${MTN_BASE_URL}/collection/v1_0/requesttopay`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Reference-Id": reference,
      "X-Target-Environment": "sandbox",
      "Ocp-Apim-Subscription-Key": process.env.MTN_MOMO_SUBSCRIPTION_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      amount: String(amount),
      currency: process.env.MTN_MOMO_CURRENCY || "UGX",
      externalId: reference,
      payer: { partyIdType: "MSISDN", partyId: phone },
      payerMessage: "SME360 sale",
      payeeNote: "SME360 sale"
    })
  }, "MTN MoMo");
}

async function checkMtnPayment(reference) {
  const token = await getMtnToken();
  const body = await requestJson(
    `${MTN_BASE_URL}/collection/v1_0/requesttopay/${encodeURIComponent(reference)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Target-Environment": "sandbox",
        "Ocp-Apim-Subscription-Key": process.env.MTN_MOMO_SUBSCRIPTION_KEY
      }
    },
    "MTN MoMo"
  );
  return normalizeProviderStatus("mtn", body.status);
}

async function createAirtelPayment({ amount, phone, reference }) {
  const token = await getAirtelToken();
  const country = process.env.AIRTEL_COUNTRY || "UG";
  const currency = process.env.AIRTEL_CURRENCY || "UGX";
  const body = await requestJson(`${AIRTEL_BASE_URL}/merchant/v1/payments/`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Country": country,
      "X-Currency": currency
    },
    body: JSON.stringify({
      reference: `SME360 ${reference}`,
      subscriber: { country, currency, msisdn: phone },
      transaction: { amount, country, currency, id: reference }
    })
  }, "Airtel Money");
  return body.data?.transaction?.id || reference;
}

async function checkAirtelPayment(transactionId) {
  const token = await getAirtelToken();
  const country = process.env.AIRTEL_COUNTRY || "UG";
  const currency = process.env.AIRTEL_CURRENCY || "UGX";
  const body = await requestJson(
    `${AIRTEL_BASE_URL}/standard/v1/payments/${encodeURIComponent(transactionId)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Country": country,
        "X-Currency": currency
      }
    },
    "Airtel Money"
  );
  return normalizeProviderStatus("airtel", body.data?.transaction?.status || body.status?.code);
}

async function createProviderPayment(provider, request) {
  if (provider === "mtn") {
    await createMtnPayment(request);
    return request.reference;
  }
  if (provider === "airtel") return createAirtelPayment(request);
  throw new PaymentGatewayError("Choose MTN MoMo or Airtel Money.", 400);
}

async function checkProviderPayment(provider, transactionId) {
  if (provider === "mtn") return checkMtnPayment(transactionId);
  if (provider === "airtel") return checkAirtelPayment(transactionId);
  throw new PaymentGatewayError("Unknown mobile money provider.", 400);
}

module.exports = {
  PaymentGatewayError,
  checkProviderPayment,
  createProviderPayment,
  normalizeProviderStatus,
  normalizeUgandanPhone
};
