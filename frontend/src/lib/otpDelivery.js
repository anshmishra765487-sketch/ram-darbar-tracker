// OTP ko asli tarike se bhejta hai:
// - Email: EmailJS (browser se direct email)
// - Phone: aapke SMS API endpoint par POST (Fast2SMS / MSG91 / apna backend)

import { getOtpConfig, emailConfigured, smsConfigured } from "./otpConfig";

const APP_NAME = "Ram Darbar Tracker";

export function isEmailIdentifier(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || "").trim());
}

export async function deliverOtp(channel, target, code) {
  if (channel === "email") return sendEmailOtp(target, code);
  return sendSmsOtp(target, code);
}

async function sendEmailOtp(email, code) {
  const cfg = getOtpConfig();
  if (!emailConfigured(cfg)) {
    throw new Error(
      "Email OTP service abhi configure nahi hai. Admin → Settings me EmailJS ki Service ID, Template ID aur Public Key daalein.",
    );
  }
  const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service_id: cfg.emailjs.serviceId,
      template_id: cfg.emailjs.templateId,
      user_id: cfg.emailjs.publicKey,
      template_params: {
        to_email: email,
        email,
        otp_code: code,
        otp: code,
        app_name: APP_NAME,
        message: `${APP_NAME} login code: ${code} (5 minute ke liye valid)`,
      },
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Email bhejne me problem aayi (${res.status}). EmailJS settings/template check karein. ${text}`.trim(),
    );
  }
  return true;
}

async function sendSmsOtp(phone, code) {
  const cfg = getOtpConfig();
  if (!smsConfigured(cfg)) {
    throw new Error(
      "SMS service abhi configure nahi hai. Admin → Settings me SMS API URL (aur API key) daalein. Bina SMS gateway ke phone par OTP nahi ja sakta.",
    );
  }
  const res = await fetch(cfg.sms.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cfg.sms.apiKey ? { Authorization: cfg.sms.apiKey } : {}),
    },
    body: JSON.stringify({
      to: phone,
      phone,
      otp: code,
      message: `${APP_NAME} login code: ${code} (5 minute ke liye valid)`,
    }),
  });
  if (!res.ok) {
    throw new Error(`SMS bhejne me problem aayi (${res.status}). SMS API settings check karein.`);
  }
  return true;
}
