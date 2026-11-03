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

// Phone number E.164 format me: +91XXXXXXXXXX
export async function sendFirebasePhoneOtp(phoneNumber) {
  const confirmation = await signInWithPhoneNumber(getAuth(app), phoneNumber, await getVerifier());
  return confirmation;
}

export async function confirmFirebasePhoneOtp(confirmation, code) {
  const user = await confirmation.confirm(String(code || "").trim());
  return user;
}
