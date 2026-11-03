// Firebase Phone Auth se phone par real OTP (SMS) bhejta hai + verify karta hai.
// Firebase Console me Authentication -> Sign-in method -> Phone enable hua hona chahiye.

import { getAuth, RecaptchaVerifier, signInWithPhoneNumber } from "firebase/auth";
import { app, auth } from "./firebase";

let verifierPromise = null;

function getVerifier() {
  if (!verifierPromise) {
    verifierPromise = new RecaptchaVerifier(auth, "firebase-recaptcha-container", {
      size: "normal",
      timeout: 60,
      captcha: { provider: "reCAPTCHA" },
    });
  }
  return verifierPromise;
}

function withTimeout(promise, ms, fallbackMessage) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(fallbackMessage || "OTP operation timeout ho gaya")), ms)),
  ]);
}

// Phone number E.164 format me: +91XXXXXXXXXX
export async function sendFirebasePhoneOtp(phoneNumber) {
  const confirmation = await withTimeout(signInWithPhoneNumber(getAuth(app), phoneNumber, await getVerifier()), 60000, "SMS bhejne me der ho rahi hai, retry karo");
  return confirmation;
}

export async function confirmFirebasePhoneOtp(confirmation, code) {
  const user = await withTimeout(confirmation.confirm(String(code || "").trim()), 30000, "OTP verify me der ho rahi hai");
  return user;
}
