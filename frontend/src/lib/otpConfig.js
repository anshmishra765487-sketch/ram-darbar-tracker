// OTP delivery settings (owner saves in Admin → Settings).
// Ye settings device ke localStorage me rehti hain.

const KEY = "rdt_otp_config";

const EMPTY = {
  emailjs: { serviceId: "", templateId: "", publicKey: "" },
  sms: { url: "", apiKey: "" },
};

export function getOtpConfig() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}");
    return {
      emailjs: { ...EMPTY.emailjs, ...(raw.emailjs || {}) },
      sms: { ...EMPTY.sms, ...(raw.sms || {}) },
    };
  } catch {
    return { emailjs: { ...EMPTY.emailjs }, sms: { ...EMPTY.sms } };
  }
}

export function saveOtpConfig(next) {
  const clean = {
    emailjs: {
      serviceId: String(next?.emailjs?.serviceId || "").trim(),
      templateId: String(next?.emailjs?.templateId || "").trim(),
      publicKey: String(next?.emailjs?.publicKey || "").trim(),
    },
    sms: {
      url: String(next?.sms?.url || "").trim(),
      apiKey: String(next?.sms?.apiKey || "").trim(),
    },
  };
  localStorage.setItem(KEY, JSON.stringify(clean));
  return clean;
}

export function emailConfigured(cfg = getOtpConfig()) {
  const { serviceId, templateId, publicKey } = cfg.emailjs;
  return Boolean(serviceId && templateId && publicKey);
}

export function smsConfigured(cfg = getOtpConfig()) {
  return Boolean(cfg.sms.url);
}
