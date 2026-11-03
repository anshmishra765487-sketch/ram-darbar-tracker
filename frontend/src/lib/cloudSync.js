// Firebase Firestore sync - HAR USER KA DATA ALAG.
//
// accounts/ram-darbar-business  -> sirf users ki list (login registry)
// accounts/data-<userId>        -> us user ka business data (trips, expenses...)
//
// Isliye ek number/email se banaya gaya data doosre account ko kabhi nahi
// dikhta. Purane shared document ka data sirf owner ke document me migrate
// hota hai (ek hi baar).

import { doc, getDoc, setDoc, onSnapshot } from "firebase/firestore";
import { CONFIGURED, db } from "./firebase";
import {
  getUsers,
  setUsers,
  getBusinessDatabase,
  setBusinessDatabase,
  setActiveUser,
  getBucketUpdatedAt,
} from "./localBackend";

const COLLECTION = "accounts";
const REGISTRY = "ram-darbar-business";
const DATA_PREFIX = "data-";
const USER_KEY = "rdt_user";

let unsubscribe = null;
let pushTimer = null;
let dirty = false;
let lastPushedAt = 0;
let activeUser = null;

function enabled() {
  return CONFIGURED && Boolean(db);
}

export function isCloudEnabled() {
  return enabled();
}

function registryRef() {
  return doc(db, COLLECTION, REGISTRY);
}

function dataRef(userId) {
  const safe = String(userId || "").replace(/[^A-Za-z0-9_-]/g, "_");
  return doc(db, COLLECTION, `${DATA_PREFIX}${safe}`);
}

function userIdOf(user) {
  return String(user?.id || user?._id || "");
}

function isOwner(user) {
  return String(user?.role || "") === "owner";
}

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || "null");
  } catch {
    return null;
  }
}

// Is device par is user ka koi business data hai ya nahi.
function hasLocalData() {
  const business = getBusinessDatabase();
  return ["trucks", "drivers", "trips", "expenses", "payments", "locations"].some(
    (name) => (business[name] || []).length > 0,
  );
}

// --- users registry -------------------------------------------------------

async function pullRegistry() {
  const snap = await getDoc(registryRef());
  if (!snap.exists()) {
    await pushRegistry();
    return false;
  }
  const data = snap.data() || {};
  // Naya format { users }. Purana document { db: { users } } bhi chalega.
  const users = Array.isArray(data.users)
    ? data.users
    : Array.isArray(data.db?.users)
      ? data.db.users
      : [];
  if (users.length) setUsers(users);
  return users.length > 0;
}

async function pushRegistry() {
  await setDoc(registryRef(), { users: getUsers(), updatedAt: Date.now() }, { merge: true });
}

// --- per-user business data ----------------------------------------------

async function pullData(user) {
  const id = userIdOf(user);
  if (!id) return false;

  const snap = await getDoc(dataRef(id));
  const data = snap.exists() ? snap.data() : null;
  if (data && data.db) {
    const cloudAt = Number(data.updatedAt || 0);
    // Is device par naya (offline) data hai to use mat dabao - wo cloud par jayega.
    if (hasLocalData() && getBucketUpdatedAt(id) > cloudAt + 1500) return false;
    setBusinessDatabase(data.db, { mergeAudit: true, updatedAt: cloudAt });
    return true;
  }

  // Pehli baar: purane shared document ka business data sirf OWNER ke
  // apne document me le jao. Doosre users ko hamesha khaali data milega.
  if (isOwner(user)) {
    let legacyDb = null;
    try {
      const legacy = await getDoc(registryRef());
      legacyDb = legacy.exists() ? legacy.data()?.db : null;
    } catch {
      legacyDb = null;
    }
    if (legacyDb && typeof legacyDb === "object") {
      setBusinessDatabase(legacyDb);
      await setDoc(dataRef(id), { db: getBusinessDatabase(), updatedAt: Date.now() }, { merge: true });
      return true;
    }
  }
  return false;
}

// --- public API -----------------------------------------------------------

// Login se pehle: sirf users registry laao (taaki login ho sake).
export async function beforeLogin() {
  if (!enabled()) return;
  try {
    await pullRegistry();
  } catch (error) {
    console.warn("Cloud registry pull failed, offline data use kar rahe hain:", error);
  }
}

// Login/signup ke baad us user ka apna data activate karo.
async function activateNow(user) {
  const id = userIdOf(user);
  if (!id) return;

  // Pichhle user ke pending changes pehle bhej do.
  if (dirty) await pushNow();

  stop();
  activeUser = { ...user, id };
  setActiveUser(id);

  if (!enabled()) return;

  try {
    const found = await pullData(activeUser);
    if (!found) await pushNow();
  } catch (error) {
    console.warn("Cloud data pull failed, local data use kar rahe hain:", error);
  }
  start();
}

// Ek ke baad ek activate chalao (double login se data race na ho).
let activation = Promise.resolve();

export function activate(user) {
  const run = () => activateNow(user);
  const next = activation.then(run, run);
  activation = next.catch(() => {});
  return next;
}

// Logout: sync band karo aur active user hatao (data milna band).
export function deactivate() {
  stop();
  if (pushTimer) {
    clearTimeout(pushTimer);
    pushTimer = null;
  }
  dirty = false;
  lastPushedAt = 0;
  activeUser = null;
  setActiveUser("");
}

// Pending changes turant bhejo (logout se pehle).
export async function flush() {
  if (pushTimer) {
    clearTimeout(pushTimer);
    pushTimer = null;
  }
  if (!enabled() || !dirty) return;
  await pushNow();
}

// Poora data (registry + active user ka data) cloud par bhejo.
export async function pushAccount() {
  await pushNow();
}

// Turant push.
export async function pushNow() {
  if (!enabled()) return;
  try {
    await pushRegistry();
    const id = userIdOf(activeUser);
    if (id) {
      await setDoc(dataRef(id), { db: getBusinessDatabase(), updatedAt: Date.now() }, { merge: true });
    }
    lastPushedAt = Date.now();
    dirty = false;
  } catch (error) {
    console.warn("Cloud push failed:", error);
  }
}

// Mutations ke baad thoda debounce karke push.
export function schedulePush() {
  if (!enabled()) return;
  dirty = true;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    pushNow();
  }, 700);
}

// Active user ke document par live updates subscribe karo.
export function start() {
  if (!enabled()) return;
  const id = userIdOf(activeUser);
  if (!id) return;
  if (unsubscribe) unsubscribe();
  unsubscribe = onSnapshot(
    dataRef(id),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (!data || !data.db) return;
      if (dirty) return; // local change pending hai, use overwrite mat karo
      const cloudAt = Number(data.updatedAt || 0);
      if (cloudAt <= lastPushedAt) return; // apna hi echo
      const id = userIdOf(activeUser);
      if (hasLocalData() && getBucketUpdatedAt(id) > cloudAt + 1500) {
        // Local data naya hai - cloud par bhej do.
        pushNow();
        return;
      }
      setBusinessDatabase(data.db, { mergeAudit: true, updatedAt: cloudAt });
    },
    (error) => console.warn("Cloud subscribe failed:", error),
  );
}

export function stop() {
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }
}

// App load par: registry laao, phir stored session ka data activate karo.
export async function resume() {
  if (!enabled()) return;
  try {
    await pullRegistry();
  } catch (error) {
    console.warn("Cloud resume registry failed:", error);
  }
  const stored = readStoredUser();
  if (stored) await activate(stored);
}
