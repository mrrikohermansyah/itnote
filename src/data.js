import { db } from "./firebase.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  runTransaction,
  serverTimestamp,
  Timestamp,
  query,
  where
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export function profileRef(uid) {
  return doc(db, "users", uid);
}

export function activeStateRef(uid) {
  return doc(db, "users", uid, "activeState", "current");
}

export function activitiesRef(uid) {
  return collection(db, "users", uid, "activities");
}

export function activityRef(uid, activityId) {
  return doc(db, "users", uid, "activities", activityId);
}

function preferencesRef(uid) {
  return doc(db, "users", uid, "settings", "preferences");
}

export async function getCustomLocations(uid) {
  const snapshot = await getDoc(preferencesRef(uid));
  const locations = snapshot.data()?.customLocations ?? [];
  if (!Array.isArray(locations) || locations.some((location) => typeof location !== "string")) {
    throw new Error("Saved custom locations have an invalid format.");
  }
  return locations.map((location) => location.trim()).filter(Boolean);
}

export async function addCustomLocation(uid, value) {
  const location = value.trim();
  if (!location) throw new Error("Custom location cannot be empty.");

  return runTransaction(db, async (transaction) => {
    const ref = preferencesRef(uid);
    const snapshot = await transaction.get(ref);
    const locations = snapshot.data()?.customLocations ?? [];
    if (!Array.isArray(locations) || locations.some((item) => typeof item !== "string")) {
      throw new Error("Saved custom locations have an invalid format.");
    }

    if (locations.some((item) => item.trim().toLowerCase() === location.toLowerCase())) {
      return false;
    }

    transaction.set(ref, {
      customLocations: [...locations, location],
      updatedAt: serverTimestamp()
    }, { merge: true });
    return true;
  });
}

export async function ensureProfile(user) {
  const ref = profileRef(user.uid);
  const snapshot = await getDoc(ref);
  const base = {
    uid: user.uid,
    displayName: user.displayName || snapshot.data()?.displayName || "",
    email: user.email || "",
    photoURL: user.photoURL || snapshot.data()?.photoURL || "",
    jobTitle: snapshot.data()?.jobTitle || "",
    provider: user.providerData?.[0]?.providerId || "password",
    createdAt: snapshot.data()?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastLoginAt: serverTimestamp()
  };
  await setDoc(ref, base, { merge: true });
  return (await getDoc(ref)).data();
}

export async function updateProfile(uid, values) {
  await updateDoc(profileRef(uid), {
    ...values,
    updatedAt: serverTimestamp()
  });
}

export async function loadActivities(uid) {
  const snapshot = await getDocs(query(activitiesRef(uid), where("ownerUid", "==", uid)));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export async function getActiveState(uid) {
  const snapshot = await getDoc(activeStateRef(uid));
  return snapshot.exists() ? snapshot.data() : null;
}

export async function startTimer(uid, values) {
  const activityId = doc(activitiesRef(uid)).id;
  const now = Timestamp.now();

  await runTransaction(db, async (transaction) => {
    const activeRef = activeStateRef(uid);
    const activeSnapshot = await transaction.get(activeRef);
    const active = activeSnapshot.data();
    if (active?.activeActivityId) {
      throw new Error("A running or paused activity is already active.");
    }

    const activity = {
      ownerUid: uid,
      inventoryCode: values.inventoryCode.trim(),
      userName: values.userName.trim(),
      location: values.location.trim(),
      workCode: values.workCode,
      remarks: values.remarks.trim(),
      activityDate: values.activityDate,
      startedAt: now,
      endedAt: null,
      status: "running",
      entryType: "timer",
      accumulatedMs: 0,
      durationMinutes: 0,
      sessions: [{ startAt: now, endAt: null, durationMs: 0 }],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    transaction.set(activityRef(uid, activityId), activity);
    transaction.set(activeRef, {
      activeActivityId: activityId,
      status: "running",
      updatedAt: serverTimestamp()
    });
  });

  return activityId;
}

export async function pauseTimer(uid, activityId) {
  const now = Timestamp.now();
  await runTransaction(db, async (transaction) => {
    const ref = activityRef(uid, activityId);
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error("Activity no longer exists.");
    const activity = snapshot.data();
    if (activity.ownerUid !== uid) throw new Error("You cannot modify this activity.");
    if (activity.status !== "running") throw new Error("Activity is not running.");

    const sessions = [...(activity.sessions || [])];
    const openIndex = sessions.findIndex((session) => !session.endAt);
    if (openIndex === -1) throw new Error("No active timer session was found.");
    const start = sessions[openIndex].startAt?.toMillis
      ? sessions[openIndex].startAt.toMillis()
      : Timestamp.now().toMillis();
    const durationMs = Math.max(0, now.toMillis() - start);
    sessions[openIndex] = { ...sessions[openIndex], endAt: now, durationMs };
    const accumulatedMs = (activity.accumulatedMs || 0) + durationMs;

    transaction.update(ref, {
      sessions,
      status: "paused",
      accumulatedMs,
      durationMinutes: Math.round((accumulatedMs / 60000) * 100) / 100,
      updatedAt: serverTimestamp()
    });
    transaction.set(activeStateRef(uid), {
      activeActivityId: activityId,
      status: "paused",
      updatedAt: serverTimestamp()
    });
  });
}

export async function resumeTimer(uid, activityId) {
  const now = Timestamp.now();
  await runTransaction(db, async (transaction) => {
    const ref = activityRef(uid, activityId);
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error("Activity no longer exists.");
    const activity = snapshot.data();
    if (activity.ownerUid !== uid) throw new Error("You cannot modify this activity.");
    if (activity.status !== "paused") throw new Error("Activity is not paused.");

    const activeRef = activeStateRef(uid);
    const activeSnapshot = await transaction.get(activeRef);
    if (activeSnapshot.exists() && activeSnapshot.data().activeActivityId !== activityId) {
      throw new Error("Another activity is active.");
    }

    transaction.update(ref, {
      sessions: [...(activity.sessions || []), { startAt: now, endAt: null, durationMs: 0 }],
      status: "running",
      updatedAt: serverTimestamp()
    });
    transaction.set(activeRef, {
      activeActivityId: activityId,
      status: "running",
      updatedAt: serverTimestamp()
    });
  });
}

export async function stopTimer(uid, activityId) {
  const now = Timestamp.now();
  await runTransaction(db, async (transaction) => {
    const ref = activityRef(uid, activityId);
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error("Activity no longer exists.");
    const activity = snapshot.data();
    if (activity.ownerUid !== uid) throw new Error("You cannot modify this activity.");
    if (!["running", "paused"].includes(activity.status)) throw new Error("Activity is already completed.");
    if (![activity.userName, activity.location, activity.workCode, activity.remarks, activity.activityDate]
      .every((value) => typeof value === "string" && value.trim())) {
      throw new Error("Complete the required activity details before stopping the timer.");
    }

    let accumulatedMs = activity.accumulatedMs || 0;
    const sessions = [...(activity.sessions || [])];
    if (activity.status === "running") {
      const openIndex = sessions.findIndex((session) => !session.endAt);
      if (openIndex !== -1) {
        const start = sessions[openIndex].startAt?.toMillis
          ? sessions[openIndex].startAt.toMillis()
          : now.toMillis();
        const durationMs = Math.max(0, now.toMillis() - start);
        sessions[openIndex] = { ...sessions[openIndex], endAt: now, durationMs };
        accumulatedMs += durationMs;
      }
    }

    transaction.update(ref, {
      sessions,
      status: "completed",
      endedAt: now,
      accumulatedMs,
      durationMinutes: Math.round((accumulatedMs / 60000) * 100) / 100,
      updatedAt: serverTimestamp()
    });
    transaction.set(activeStateRef(uid), {
      activeActivityId: null,
      status: "idle",
      updatedAt: serverTimestamp()
    });
  });
}

export async function cancelTimer(uid, activityId) {
  await runTransaction(db, async (transaction) => {
    const ref = activityRef(uid, activityId);
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error("Activity no longer exists.");

    const activity = snapshot.data();
    if (activity.ownerUid !== uid) throw new Error("You cannot cancel this activity.");
    if (activity.entryType !== "timer" || !["running", "paused"].includes(activity.status)) {
      throw new Error("Only a running or paused timer can be cancelled.");
    }

    const activeRef = activeStateRef(uid);
    const activeSnapshot = await transaction.get(activeRef);
    const activeId = activeSnapshot.data()?.activeActivityId;
    if (activeId && activeId !== activityId) {
      throw new Error("Another activity is active; this activity cannot be cancelled.");
    }

    transaction.delete(ref);
    transaction.set(activeRef, {
      activeActivityId: null,
      status: "idle",
      updatedAt: serverTimestamp()
    });
  });
}

export async function createManualActivity(uid, values, durationMs) {
  const ref = doc(activitiesRef(uid));
  const startedAt = Timestamp.fromDate(values.startedAt);
  const endedAt = Timestamp.fromDate(values.endedAt);
  await setDoc(ref, {
    ownerUid: uid,
    inventoryCode: values.inventoryCode.trim(),
    userName: values.userName.trim(),
    location: values.location.trim(),
    workCode: values.workCode,
    remarks: values.remarks.trim(),
    activityDate: values.activityDate,
    startedAt,
    endedAt,
    status: "completed",
    entryType: "manual",
    accumulatedMs: durationMs,
    durationMinutes: Math.round((durationMs / 60000) * 100) / 100,
    sessions: [{ startAt: startedAt, endAt: endedAt, durationMs }],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  return ref.id;
}

export async function updateActivity(uid, activityId, values) {
  await updateDoc(activityRef(uid, activityId), {
    ...values,
    updatedAt: serverTimestamp()
  });
}

export async function deleteActivity(uid, activityId) {
  await deleteDoc(activityRef(uid, activityId));
  const active = await getDoc(activeStateRef(uid));
  if (active.exists() && active.data().activeActivityId === activityId) {
    await setDoc(activeStateRef(uid), {
      activeActivityId: null,
      status: "idle",
      updatedAt: serverTimestamp()
    });
  }
}
