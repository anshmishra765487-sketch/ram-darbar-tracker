// Payment collection settings — UPI ID aur QR scanner image.
// Ye settings phone/browser ke localStorage me rehti hain. Default me
// Ram Darbar ke Navi UPI QR ka use hota hai, taaki har device par kaam kare.

const KEY = "rdt_payment_config_v1";

export const DEFAULT_PAYMENT_CONFIG = {
  upiId: "8176872843-2@naviaxis",
  payeeName: "SIDDHANT SHUKLA",
  // Custom QR image (data URL). Khaali ho to public/payment-qr.jpeg dikhta hai.
  qrImage: "",
};

function readRaw() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function getPaymentConfig() {
  const raw = readRaw();
  return {
    ...DEFAULT_PAYMENT_CONFIG,
    ...raw,
    upiId: String(raw.upiId ?? DEFAULT_PAYMENT_CONFIG.upiId).trim(),
    payeeName: String(raw.payeeName ?? DEFAULT_PAYMENT_CONFIG.payeeName).trim(),
    qrImage: String(raw.qrImage || ""),
  };
}

export function savePaymentConfig(next) {
  const merged = {
    ...getPaymentConfig(),
    ...(next || {}),
  };
  merged.upiId = String(merged.upiId || "").trim();
  merged.payeeName = String(merged.payeeName || "").trim();
  merged.qrImage = String(merged.qrImage || "");
  try {
    localStorage.setItem(KEY, JSON.stringify(merged));
  } catch {
    /* storage full / disabled */
  }
  return merged;
}

export function resetPaymentConfig() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  return getPaymentConfig();
}

/** UPI deep link — GPay / PhonePe / Paytm / kisi bhi UPI app me khulega. */
export function buildUpiLink({ upiId, payeeName, amount, note } = {}) {
  const vpa = String(upiId || "").trim();
  if (!vpa) return "";
  const params = [
    `pa=${encodeURIComponent(vpa)}`,
    `pn=${encodeURIComponent(String(payeeName || "Ram Darbar Transport").trim() || "Ram Darbar Transport")}`,
    "cu=INR",
  ];
  const value = Number(amount || 0);
  if (value > 0) params.push(`am=${value.toFixed(2)}`);
  const text = String(note || "").trim().slice(0, 50);
  if (text) params.push(`tn=${encodeURIComponent(text)}`);
  return `upi://pay?${params.join("&")}`;
}

/** QR image ka URL — custom upload, warna bundled Navi QR. */
export function paymentQrSrc(config) {
  const custom = String(config?.qrImage || "").trim();
  if (custom) return custom;
  const base = (import.meta.env && import.meta.env.BASE_URL) || "/";
  return `${base}payment-qr.jpeg`;
}
