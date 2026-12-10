// firebase/firestore.js
// Complete Firestore data layer — replaces all mock Node.js fetch() calls
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  increment,
  arrayUnion,
  arrayRemove,
  runTransaction,
  writeBatch,
} from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL, getBlob } from 'firebase/storage';
import { getToken } from 'firebase/app-check';
import { appCheck, auth, db, storage } from './config';
import { isDemoMode, getDemoAuthUser, demoApi } from '../demo/demoStore';
import { normalizeRounds } from '../utils/rounds';

// ─────────────────────────────────────────────
// USERS
// ─────────────────────────────────────────────

export const getUserProfile = async (uid) => {
  if (isDemoMode()) return demoApi.getUserProfile(uid);
  if (uid === auth.currentUser?.uid) {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  }
  const response = await postOrinAction(`/api/profiles/directory/${encodeURIComponent(uid)}`, {});
  return response.json();
};

export const getAllUsers = async () => {
  if (isDemoMode()) return demoApi.getAllUsers();
  const response = await postOrinAction('/api/profiles/directory', {});
  return (await response.json()).users;
};

export const isUsernameUnique = async username => {
  if (isDemoMode()) return true;
  const response = await postOrinAction('/api/profiles/username-availability', { username });
  return (await response.json()).available;
};

export const getUserProfileByUsername = async username => {
  if (isDemoMode()) {
    const user = demoApi.getAllUsers().find((u) => (u.username || '').toLowerCase() === String(username || '').toLowerCase());
    if (!user) return null;
    return { ...user, achievements: demoApi.getUserAchievements(user.id) };
  }
  const endpoint = import.meta.env.VITE_ORIN_API_URL;
  if (!username || !endpoint) return null;
  const response = await fetch(new URL(`/api/profiles/public/${encodeURIComponent(username)}`, endpoint));
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Unable to load this portfolio.');
  return response.json();
};

export const updateUserProfile = async (uid, data) => {
  if (isDemoMode()) {
    demoApi.updateUserProfile(uid, data);
    return;
  }
  await setDoc(doc(db, 'users', uid), {
    ...data,
    updatedAt: serverTimestamp(),
  }, { merge: true });
};

// ─────────────────────────────────────────────
// EVENTS
// ─────────────────────────────────────────────

/** Fetch all published events */
export const getAllEvents = async () => {
  if (isDemoMode()) return demoApi.getAllEvents();
  const q = query(
    collection(db, 'events'),
    where('status', 'in', ['Active', 'Published', 'Registration Closed', 'In Progress', 'Completed']),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

/** Real-time subscription to published events */
export const subscribeToAllEvents = (callback, onError) => {
  if (isDemoMode()) {
    callback(demoApi.getAllEvents());
    const onDemo = () => callback(demoApi.getAllEvents());
    window.addEventListener('orin-demo-change', onDemo);
    return () => window.removeEventListener('orin-demo-change', onDemo);
  }
  const q = query(
    collection(db, 'events'),
    where('status', 'in', ['Active', 'Published', 'Registration Closed', 'In Progress', 'Completed']),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => {
      console.error('subscribeToAllEvents fallback:', err);
      getAllEvents().then(callback).catch((e) => onError?.(e));
    },
  );
};

/** Fetch a single event */
export const getEvent = async (eventId) => {
  if (isDemoMode()) return demoApi.getEvent(eventId);
  const snap = await getDoc(doc(db, 'events', eventId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

/** Fetch organizer-defined rounds from subcollection */
export const getEventRounds = async (eventId) => {
  if (isDemoMode()) return demoApi.getEventRounds(eventId);
  try {
    const q = query(collection(db, 'events', eventId, 'rounds'), orderBy('order', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    return [];
  }
};

// Keep the embedded projection for event lists and older clients.
function prepareEventRounds(rounds) {
  const cleanRounds = rounds.flatMap((round, order) => {
    const [normalized] = normalizeRounds([round]);
    if (!normalized) return [];
    const fields = typeof round === 'object' ? { ...round } : {};
    delete fields.updatedAt;
    return [{
      ...fields,
      ...normalized,
      id: fields.id || `round-${order + 1}`,
      cutoffCount: normalized.cutoffCount === '' ? null : normalized.cutoffCount,
      order,
    }];
  });
  if (new Set(cleanRounds.map((round) => round.id)).size !== cleanRounds.length) {
    throw new Error('Each round must have a unique ID.');
  }
  return cleanRounds;
}

function writeRoundDocuments(writer, eventRef, rounds) {
  for (const round of rounds) {
    writer.set(doc(eventRef, 'rounds', round.id), { ...round, updatedAt: serverTimestamp() });
  }
}

/** Fetch events created by or co-organized by a specific organizer */
export const getOrganizerEvents = async (organizerId) => {
  if (isDemoMode()) return demoApi.getOrganizerEvents(organizerId);
  const primaryQuery = query(
    collection(db, 'events'),
    where('organizerId', '==', organizerId),
    orderBy('createdAt', 'desc')
  );
  const coQuery = query(
    collection(db, 'events'),
    where('coOrganizerIds', 'array-contains', organizerId)
  );
  const [primarySnap, coSnap] = await Promise.all([
    getDocs(primaryQuery),
    getDocs(coQuery).catch(() => ({ docs: [] })),
  ]);
  const map = new Map();
  primarySnap.docs.forEach((d) => map.set(d.id, { id: d.id, ...d.data(), isPrimaryOrganizer: true }));
  coSnap.docs.forEach((d) => {
    if (!map.has(d.id)) map.set(d.id, { id: d.id, ...d.data(), isCoOrganizer: true });
  });
  return [...map.values()];
};

function eventContent(data) {
  const aboutText = data.description ?? data.aboutText ?? '';
  const themeAndTracks = {
    intro: data.themeIntro ?? data.themeAndTracks?.intro ?? '',
    tracks: data.tracks ?? data.themeAndTracks?.tracks ?? [],
  };
  return {
    aboutText, themeAndTracks,
    description: aboutText, themeIntro: themeAndTracks.intro, tracks: themeAndTracks.tracks,
    details: data.details ?? '', gallery: data.gallery ?? [], contacts: data.contacts ?? [],
    rewards: data.rewards ?? [], aboutHost: data.aboutHost ?? '',
  };
}

/** Create a new event */
export const createEvent = async (organizerId, eventData) => {
  eventData = { ...eventData, ...eventContent(eventData) };
  if (isDemoMode()) return demoApi.createEvent(organizerId, eventData);
  const { claims } = await auth.currentUser.getIdTokenResult();
  const initialRounds = prepareEventRounds(Array.isArray(eventData.rounds) && eventData.rounds.length
    ? eventData.rounds
    : [{
        name: 'Registration & Screening',
        type: 'Registration',
        startDate: eventData.date || '',
        endDate: eventData.registrationDeadline || eventData.date || '',
      }]);
  const eventRef = doc(collection(db, 'events'));
  const batch = writeBatch(db);
  batch.set(eventRef, {
    ...eventData,
    organizerId,
    institutionScope: claims.verifiedInstitution ?? null,
    currentRoundIndex: 0,
    rounds: initialRounds,
    registeredCount: 0,
    viewsCount: 0,
    viewCount: 0,
    status: 'Draft',
    lifecycleStatus: 'draft',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  writeRoundDocuments(batch, eventRef, initialRounds);
  await batch.commit();
  return eventRef.id;
};

/** Update event data */
export const updateEvent = async (eventId, data) => {
  const lockedFields = new Set([
    'id', 'status', 'lifecycleStatus', 'viewCount', 'viewsCount', 'createdAt',
    'updatedAt', 'organizerId', 'institutionScope', 'registeredCount', 'publishedAt',
    'approvalRequestedAt', 'resultsPublishedAt', 'moderationStatus', 'coOrganizerIds',
    'coOrganizerProfiles', 'currentRoundIndex',
  ]);
  data = Object.fromEntries(Object.entries(data).filter(([key]) => !lockedFields.has(key)));
  if (Array.isArray(data.rounds)) data = { ...data, ...eventContent(data) };
  if (isDemoMode()) {
    demoApi.updateEvent(eventId, data);
    return;
  }
  const eventRef = doc(db, 'events', eventId);
  if (!Array.isArray(data.rounds)) {
    await updateDoc(eventRef, { ...data, updatedAt: serverTimestamp() });
    return;
  }

  const rounds = prepareEventRounds(data.rounds);
  const keepIds = new Set(rounds.map((round) => round.id));
  // Include older subcollection documents that were never mirrored on the parent.
  const existing = await getDocsFromServer(collection(eventRef, 'rounds'));
  await runTransaction(db, async (transaction) => {
    const event = await transaction.get(eventRef);
    if (!event.exists()) throw new Error('This event no longer exists.');

    // Reading the parent serializes concurrent edits. Its current mirror can
    // contain rounds added since the subcollection query above.
    const oldIds = new Set([
      ...existing.docs.map((entry) => entry.id),
      ...normalizeRounds(event.data().rounds).map((round) => round.id),
    ]);
    for (const id of oldIds) {
      if (!keepIds.has(id)) transaction.delete(doc(eventRef, 'rounds', id));
    }
    writeRoundDocuments(transaction, eventRef, rounds);
    transaction.update(eventRef, { ...data, rounds, updatedAt: serverTimestamp() });
  });
};

/** Advance event to next round (server-side with participant notifications) */
export const advanceEventRound = async (eventId, roundIndex = null) => {
  if (isDemoMode()) return demoApi.advanceEventRound(eventId, roundIndex);
  const response = await postOrinAction(
    `/api/event-publication/${encodeURIComponent(eventId)}/advance-round`,
    roundIndex !== null ? { roundIndex } : {},
    true
  );
  return response.json();
};

// ─────────────────────────────────────────────
// REGISTRATIONS
// ─────────────────────────────────────────────

async function postOrinAction(path, body, attest = false) {
  const endpoint = import.meta.env.VITE_ORIN_API_URL;
  if (!endpoint || !auth.currentUser || (attest && !appCheck)) {
    throw new Error('ORIN API is unavailable in this environment.');
  }
  const headers = {
    Authorization: `Bearer ${await auth.currentUser.getIdToken()}`,
    'Content-Type': 'application/json',
  };
  if (attest) headers['X-Firebase-AppCheck'] = (await getToken(appCheck)).token;
  const response = await fetch(new URL(path, endpoint), {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message || 'ORIN API request failed.');
  }
  return response;
}

/** Register the signed-in user for an event. */
export const registerForEvent = (eventId, registrationData) => {
  if (isDemoMode()) {
    const u = getDemoAuthUser();
    return Promise.resolve(demoApi.registerForEvent(eventId, u.uid, registrationData));
  }
  return postOrinAction(`/api/firebase-registrations/${encodeURIComponent(eventId)}`, {
    registrationData,
    consent: true,
  });
};

export const getEventMetrics = async eventId => {
  if (isDemoMode()) return demoApi.getEventMetrics(eventId);
  const response = await postOrinAction(`/api/event-metrics/${encodeURIComponent(eventId)}`, {}, true);
  return response.json();
};

export const checkEventReadiness = async event => {
  if (isDemoMode()) {
    const issues = [];
    if (!event?.title?.trim()) issues.push('Enter an event title.');
    if (!event?.description?.trim()) issues.push('Describe the event.');
    if (!event?.date) issues.push('Enter a valid start date.');
    return issues;
  }
  const response = await postOrinAction('/api/event-publication/check', event, true);
  return (await response.json()).issues;
};

export const publishEvent = eventId => {
  if (isDemoMode()) {
    demoApi.publishEvent(eventId);
    return Promise.resolve();
  }
  return postOrinAction(`/api/event-publication/${encodeURIComponent(eventId)}/publish`, {}, true);
};

export const cancelRegistration = eventId => {
  if (isDemoMode()) {
    const u = getDemoAuthUser();
    demoApi.cancelRegistration(eventId, u.uid);
    return Promise.resolve();
  }
  return postOrinAction(`/api/firebase-registrations/${encodeURIComponent(eventId)}/cancel`, {});
};

/** Get registrations for an event (organizer view) */
export const getEventRegistrations = async (eventId) => {
  if (isDemoMode()) return demoApi.getEventRegistrations(eventId);
  const snap = await getDocs(collection(db, 'events', eventId, 'registrations'));
  return snap.docs.map(snapshot => {
    const registration = snapshot.data();
    const details = registration.formData?.registrationData;
    return {
      id: snapshot.id,
      ...registration,
      autoFilledProfile: registration.autoFilledProfile ?? (details ? {
        name: [details.firstName, details.lastName].filter(Boolean).join(' '),
        email: details.email,
        institution: details.institute,
        degreeProgram: details.course,
        academicYear: details.gradYear,
      } : {}),
    };
  });
};

/** Get a user's registered events */
export const getUserRegistrations = async (userId) => {
  if (isDemoMode()) return demoApi.getUserRegistrations(userId);
  const userDoc = await getDoc(doc(db, 'users', userId));
  if (!userDoc.exists()) return [];
  const eventIds = userDoc.data().registeredEvents || [];
  if (eventIds.length === 0) return [];
  const events = await Promise.all(eventIds.map((id) => getEvent(id)));
  return events.filter(Boolean);
};

/** Get a single registration for an event */
export const getEventRegistration = async (eventId, userId) => {
  if (isDemoMode()) return demoApi.getEventRegistration(eventId, userId);
  const snap = await getDoc(doc(db, 'events', eventId, 'registrations', userId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

/** Get user certificate for an event */
export const getUserCertificateForEvent = async (eventId, userId) => {
  if (isDemoMode()) return demoApi.getUserCertificateForEvent(eventId, userId);
  const q = query(
    collection(db, 'certificates'),
    where('eventId', '==', eventId),
    where('userId', '==', userId)
  );
  const snap = await getDocs(q);
  return !snap.empty ? { id: snap.docs[0].id, ...snap.docs[0].data() } : null;
};

/** Get all certificates for a user */
export const getUserCertificates = async (userId) => {
  if (isDemoMode()) return demoApi.getUserCertificates(userId);
  const q = query(
    collection(db, 'certificates'),
    where('userId', '==', userId)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

/** Add a manual certificate for a user */
export const addCertificate = async (userId, certData) => {
  const ref = await addDoc(collection(db, 'certificates'), {
    userId,
    ...certData,
    isManual: true,
    issuedAt: serverTimestamp(),
  });
  return ref.id;
};

/** Update registration status (organizer: Approved, Rejected, Waitlisted) */
export const updateRegistrationStatus = (eventId, userId, status, note = '') => {
  if (isDemoMode()) {
    demoApi.updateRegistrationStatus(eventId, userId, status, note);
    return Promise.resolve();
  }
  return postOrinAction(
    `/api/registration-review/${encodeURIComponent(eventId)}/${encodeURIComponent(userId)}`,
    { status, ...(note ? { note } : {}) },
    true,
  );
};

export const bulkUpdateRegistrationStatus = async (eventId, userIds, status, note = '') => {
  if (isDemoMode()) return demoApi.bulkUpdateRegistrationStatus(eventId, userIds, status, note);
  const response = await postOrinAction(
    `/api/registration-review/${encodeURIComponent(eventId)}/bulk`,
    { userIds, status, ...(note ? { note } : {}) },
    true,
  );
  return response.json();
};

// ─────────────────────────────────────────────
// SUBMISSIONS
// ─────────────────────────────────────────────

/** Save a draft or final submission through the trusted API. */
export const submitProject = (eventId, submissionData) => {
  if (isDemoMode()) {
    const u = getDemoAuthUser();
    demoApi.submitProject(eventId, u.uid, submissionData);
    return Promise.resolve();
  }
  return postOrinAction(`/api/projects/${encodeURIComponent(eventId)}`, submissionData);
};

/** Upload project content without creating a public download link. */
export const uploadSubmissionFile = (eventId, userId, file, onProgress) => {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-150);
  const path = `submissions/${eventId}/${userId}/${crypto.randomUUID()}_${safeName}`;
  const task = uploadBytesResumable(ref(storage, path), file);
  return new Promise((resolve, reject) => {
    task.on('state_changed', snapshot => {
      onProgress?.((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
    }, reject, () => resolve(path));
  });
};

export const downloadSubmissionFile = async file => {
  if (!file.path) {
    if (typeof file.url !== 'string' || !file.url.startsWith('https://')) throw new Error('File unavailable.');
    window.open(file.url, '_blank', 'noopener,noreferrer');
    return;
  }
  const blob = await getBlob(ref(storage, file.path), 50 * 1024 * 1024);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

/** Get all submissions for an event (organizer/judge view), including per-round submissions */
export const getEventSubmissions = async (eventId) => {
  if (isDemoMode()) return demoApi.getEventSubmissions(eventId);
  const snap = await getDocs(collection(db, 'events', eventId, 'submissions'));
  const expanded = await Promise.all(
    snap.docs.map(async (d) => {
      const base = { id: d.id, userId: d.id, ...d.data() };
      const roundSnap = await getDocs(collection(db, 'events', eventId, 'submissions', d.id, 'rounds')).catch(() => null);
      if (roundSnap && !roundSnap.empty) {
        return roundSnap.docs.map((rd) => ({
          id: `${d.id}__${rd.id}`,
          userId: d.id,
          roundId: rd.id,
          ...rd.data(),
        }));
      }
      return [base];
    })
  );
  return expanded.flat();
};

/** Save a verified organizer's evaluation. */
export const evaluateSubmission = (eventId, userId, evaluation) => {
  if (isDemoMode()) {
    demoApi.evaluateSubmission(eventId, userId, evaluation);
    return Promise.resolve();
  }
  return postOrinAction(
    `/api/projects/${encodeURIComponent(eventId)}/${encodeURIComponent(userId)}/evaluate`,
    evaluation,
    true,
  );
};

export const publishEventResults = eventId => {
  if (isDemoMode()) {
    demoApi.publishEventResults(eventId);
    return Promise.resolve();
  }
  return postOrinAction(`/api/projects/${encodeURIComponent(eventId)}/publish-results`, {}, true);
};

export const getEventResult = async (eventId, uid) => {
  if (isDemoMode()) return demoApi.getEventResult(eventId, uid);
  const snapshot = await getDoc(doc(db, 'events', eventId, 'results', uid));
  return snapshot.exists() ? snapshot.data() : null;
};

// ─────────────────────────────────────────────
// TEAMS
// ─────────────────────────────────────────────

/** Create a team for the signed-in member. */
export const createTeam = async (name, eventId) => {
  const response = await postOrinAction('/api/teams/create', { name, eventId });
  return response.json();
};

/** Join a team using its invitation code. */
export const joinTeam = async code => {
  const response = await postOrinAction('/api/teams/join', { code });
  return response.json();
};

export const subscribeToTeam = (teamId, callback) => {
  if (isDemoMode()) {
    callback(demoApi.getTeam(teamId));
    return () => {};
  }
  return onSnapshot(doc(db, 'teams', teamId), (docSnap) => {
    if (docSnap.exists()) {
      callback({ id: docSnap.id, ...docSnap.data() });
    } else {
      callback(null);
    }
  });
};

export const disbandTeam = teamId =>
  postOrinAction(`/api/teams/${encodeURIComponent(teamId)}/disband`, {});

export const updateTeamLinks = async (teamId, linksArray) => {
  await updateDoc(doc(db, 'teams', teamId), {
    links: linksArray
  });
};

export const updateTeamVault = async (teamId, vaultArray) => {
  await updateDoc(doc(db, 'teams', teamId), {
    vault: vaultArray
  });
};

/** Send a message in a team chat */
export const sendTeamMessage = async (teamId, userId, displayName, text) => {
  if (isDemoMode()) {
    demoApi.sendTeamMessage(teamId, userId, displayName, text);
    return;
  }
  await addDoc(collection(db, 'teams', teamId, 'messages'), {
    userId,
    displayName,
    text,
    timestamp: serverTimestamp(),
  });
};

/** Subscribe to team messages (real-time) */
export const subscribeToTeamMessages = (teamId, callback) => {
  if (isDemoMode()) {
    callback(demoApi.getTeamMessages(teamId));
    const onChange = () => callback(demoApi.getTeamMessages(teamId));
    window.addEventListener('orin-demo-change', onChange);
    return () => window.removeEventListener('orin-demo-change', onChange);
  }
  const q = query(
    collection(db, 'teams', teamId, 'messages'),
    orderBy('timestamp', 'asc'),
    limit(100)
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
};

// ─────────────────────────────────────────────
// NOTIFICATIONS
// ─────────────────────────────────────────────

/** Subscribe to a user's notifications (real-time) */
export const subscribeToNotifications = (userId, callback) => {
  if (isDemoMode()) {
    callback(demoApi.getNotifications(userId));
    const onChange = () => callback(demoApi.getNotifications(userId));
    window.addEventListener('orin-demo-change', onChange);
    return () => window.removeEventListener('orin-demo-change', onChange);
  }
  const q = query(
    collection(db, 'users', userId, 'notifications'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
};

/** Mark a notification as read */
export const markNotificationRead = async (userId, notificationId) => {
  if (isDemoMode()) {
    demoApi.markNotificationRead(userId, notificationId);
    window.dispatchEvent(new Event('orin-demo-change'));
    return;
  }
  await updateDoc(doc(db, 'users', userId, 'notifications', notificationId), {
    read: true,
  });
};

/** Delete a notification */
export const deleteNotification = async (userId, notificationId) => {
  if (isDemoMode()) {
    demoApi.deleteNotification(userId, notificationId);
    window.dispatchEvent(new Event('orin-demo-change'));
    return;
  }
  await deleteDoc(doc(db, 'users', userId, 'notifications', notificationId));
};

// ─────────────────────────────────────────────
// COMMUNITIES / ANNOUNCEMENTS
// ─────────────────────────────────────────────

/** Post an announcement in an event community */
export const postAnnouncement = async (eventId, organizerId, message, pinned = false) => {
  if (isDemoMode()) {
    demoApi.postAnnouncement(eventId, organizerId, message, pinned);
    return;
  }
  await addDoc(collection(db, 'events', eventId, 'announcements'), {
    organizerId,
    message,
    pinned,
    createdAt: serverTimestamp(),
  });
};

/** Get announcements for an event */
export const getAnnouncements = async (eventId) => {
  if (isDemoMode()) return demoApi.getAnnouncements(eventId);
  const q = query(
    collection(db, 'events', eventId, 'announcements'),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

// ─────────────────────────────────────────────
// CERTIFICATES
// ─────────────────────────────────────────────

/** Issue a verified credential to an eligible participant. */
export const issueCertificate = async (eventId, userId) => {
  if (isDemoMode()) return demoApi.issueCertificate(eventId, userId);
  const response = await postOrinAction(
    `/api/credentials/${encodeURIComponent(eventId)}/${encodeURIComponent(userId)}/issue`,
    {},
    true,
  );
  return (await response.json()).certId;
};

export const revokeCertificate = (certId) =>
  postOrinAction(`/api/credentials/${encodeURIComponent(certId)}/revoke`, {}, true);

function credentialUrl(certId, suffix = '') {
  const endpoint = import.meta.env.VITE_ORIN_API_URL;
  if (!endpoint) throw new Error('The credential registry is unavailable in this environment.');
  return new URL(`/api/credentials/${encodeURIComponent(certId)}${suffix}`, endpoint);
}

export const certificatePdfUrl = certId => credentialUrl(certId, '/pdf').href;

export const verifyCertificate = async (certId) => {
  if (isDemoMode()) return demoApi.verifyCertificate(certId);
  const response = await fetch(credentialUrl(certId));
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Unable to read the credential registry.');
  return response.json();
};

/** Upload an event banner to Firebase Storage */
export const uploadEventBanner = async (file, onProgress) => {
  const path = `banners/${Date.now()}_${file.name}`;
  const fileRef = ref(storage, path);
  const uploadTask = uploadBytesResumable(fileRef, file);

  return new Promise((resolve, reject) => {
    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        if (onProgress) onProgress(progress);
      },
      reject,
      async () => {
        const url = await getDownloadURL(uploadTask.snapshot.ref);
        resolve(url);
      }
    );
  });
};

/** Upload a file for a team workspace vault */
export const uploadTeamFile = async (teamId, file, onProgress) => {
  const path = `teams/${teamId}/vault/${Date.now()}_${file.name}`;
  const fileRef = ref(storage, path);
  const uploadTask = uploadBytesResumable(fileRef, file);

  return new Promise((resolve, reject) => {
    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        if (onProgress) onProgress(progress);
      },
      reject,
      async () => {
        const url = await getDownloadURL(uploadTask.snapshot.ref);
        resolve(url);
      }
    );
  });
};

/** Add a file metadata entry to the team vault list */
export const addTeamVaultFile = async (teamId, fileData) => {
  await updateDoc(doc(db, 'teams', teamId), {
    vault: arrayUnion(fileData),
    updatedAt: serverTimestamp(),
  });
};

/** Leave a team workspace */
export const leaveTeam = teamId =>
  postOrinAction(`/api/teams/${encodeURIComponent(teamId)}/leave`, {});

/** Get all communities */
export const getCommunities = async () => {
  const snap = await getDocs(collection(db, 'communities'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

/** Create a new community */
export const createCommunity = async (commData) => {
  const ref = await addDoc(collection(db, 'communities'), {
    ...commData,
    membersCount: commData.memberIds?.length || 1,
    createdAt: serverTimestamp()
  });
  
  if (commData.memberIds && commData.memberIds.length > 0) {
    const creatorId = commData.memberIds[0];
    await updateDoc(doc(db, 'users', creatorId), {
      joinedCommunities: arrayUnion(ref.id)
    });
  }
  return ref.id;
};

/** Join a community */
export const joinCommunity = async (userId, communityId) => {
  await updateDoc(doc(db, 'communities', communityId), {
    memberIds: arrayUnion(userId),
    membersCount: increment(1)
  });
  await updateDoc(doc(db, 'users', userId), {
    joinedCommunities: arrayUnion(communityId)
  });
};

/** Leave a community */
export const leaveCommunity = async (userId, communityId) => {
  await updateDoc(doc(db, 'communities', communityId), {
    memberIds: arrayRemove(userId),
    membersCount: increment(-1)
  });
  await updateDoc(doc(db, 'users', userId), {
    joinedCommunities: arrayRemove(communityId)
  });
};

/** Send message inside a community chat */
export const sendCommunityMessage = async (communityId, userId, displayName, text) => {
  await addDoc(collection(db, 'communities', communityId, 'messages'), {
    userId,
    displayName,
    text,
    timestamp: serverTimestamp(),
  });
};

/** Subscribe to community messages (real-time) */
export const subscribeToCommunityMessages = (communityId, callback) => {
  const q = query(
    collection(db, 'communities', communityId, 'messages'),
    orderBy('timestamp', 'asc'),
    limit(100)
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
};

/** Create a support ticket in Firestore */
export const createSupportTicket = async (ticketData) => {
  const ref = await addDoc(collection(db, 'tickets'), {
    ...ticketData,
    status: 'Open',
    createdAt: serverTimestamp()
  });
  return ref.id;
};

/** Save assessment results */
export const submitAssessment = async (eventId, userId, assessmentData) => {
  const ref = doc(db, 'events', eventId, 'assessments', userId);
  await setDoc(ref, {
    userId,
    eventId,
    ...assessmentData,
    submittedAt: serverTimestamp()
  });
};

/** Retrieve assessment results */
export const getAssessment = async (eventId, userId) => {
  const snap = await getDoc(doc(db, 'events', eventId, 'assessments', userId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

/** Check in a participant */
export const checkInParticipant = (eventId, userId) => {
  if (isDemoMode()) {
    demoApi.checkInParticipant(eventId, userId);
    return Promise.resolve();
  }
  return postOrinAction(
    `/api/registration-review/${encodeURIComponent(eventId)}/${encodeURIComponent(userId)}`,
    { action: 'check-in' },
    true,
  );
};

/** Post an emergency alert for an event */
export const addEmergencyAlert = async (eventId, message) => {
  await addDoc(collection(db, 'events', eventId, 'emergencies'), {
    message,
    createdAt: serverTimestamp()
  });
};

/** Subscribe to emergencies for an event */
export const subscribeToEmergencies = (eventId, callback) => {
  if (isDemoMode()) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'events', eventId, 'emergencies'),
    orderBy('createdAt', 'desc'),
    limit(5)
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
};

// ─────────────────────────────────────────────
// ACHIEVEMENTS & PORTFOLIOS
// ─────────────────────────────────────────────

/** Get all achievements for a user */
export const getUserAchievements = async (userId) => {
  if (isDemoMode()) return demoApi.getUserAchievements(userId);
  const q = query(
    collection(db, 'achievements'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

/** Add a new achievement */
export const addAchievement = async (userId, data) => {
  const ref = await addDoc(collection(db, 'achievements'), {
    ...data,
    userId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
};

/** Update an achievement */
export const updateAchievement = async (achievementId, data) => {
  await updateDoc(doc(db, 'achievements', achievementId), {
    ...data,
    updatedAt: serverTimestamp(),
  });
};

/** Delete an achievement */
export const deleteAchievement = async (achievementId) => {
  await deleteDoc(doc(db, 'achievements', achievementId));
};

// ─────────────────────────────────────────────
// TEAM WORKSPACE EXTENSIONS (Kanban & Quick Links)
// ─────────────────────────────────────────────

export const addTeamTask = async (teamId, taskData) => {
  await updateDoc(doc(db, 'teams', teamId), {
    tasks: arrayUnion({
      id: `task_${Date.now()}`,
      ...taskData,
      createdAt: new Date().toISOString()
    })
  });
};

export const updateTeamTaskStatus = async (teamId, tasksArray) => {
  // Overwrites the entire tasks array for reordering/status changes
  await updateDoc(doc(db, 'teams', teamId), {
    tasks: tasksArray
  });
};

export const addTeamLink = async (teamId, linkData) => {
  await updateDoc(doc(db, 'teams', teamId), {
    links: arrayUnion({
      id: `link_${Date.now()}`,
      ...linkData,
      createdAt: new Date().toISOString()
    })
  });
};

// ─────────────────────────────────────────────
// SAVED EVENTS
// ─────────────────────────────────────────────

export const toggleSaveEvent = async (userId, eventId) => {
  if (isDemoMode()) {
    demoApi.toggleSaveEvent(userId, eventId);
    return;
  }
  const userRef = doc(db, 'users', userId);
  const userDoc = await getDoc(userRef);
  if (!userDoc.exists()) return;
  const saved = userDoc.data().savedEvents || [];
  if (saved.includes(eventId)) {
    await updateDoc(userRef, { savedEvents: arrayRemove(eventId) });
  } else {
    await updateDoc(userRef, { savedEvents: arrayUnion(eventId) });
  }
};

export const getUserSavedEvents = async (userId) => {
  if (isDemoMode()) return demoApi.getUserSavedEvents(userId);
  const userDoc = await getDoc(doc(db, 'users', userId));
  if (!userDoc.exists()) return [];
  const eventIds = userDoc.data().savedEvents || [];
  if (eventIds.length === 0) return [];
  const events = await Promise.all(eventIds.map((id) => getEvent(id)));
  return events.filter(Boolean);
};



export const assignProjectEvaluator = async (eventId, userId, email) => {
  if (isDemoMode()) return demoApi.assignProjectEvaluator(eventId, userId, email);
  return postOrinAction(`/api/projects/${encodeURIComponent(eventId)}/${encodeURIComponent(userId)}/assign`, { email }, true);
};

export const getEvaluationQueue = async () => {
  if (isDemoMode()) return demoApi.getEvaluationQueue();
  const response = await postOrinAction('/api/projects/evaluator/queue', {}, true);
  return (await response.json()).assignments;
};

export const submitAssignedEvaluation = async (eventId, submissionUid, evaluation) => {
  if (isDemoMode()) return demoApi.submitAssignedEvaluation(eventId, submissionUid, evaluation);
  return postOrinAction(
    `/api/projects/evaluator/${encodeURIComponent(eventId)}/${encodeURIComponent(submissionUid)}`,
    evaluation,
    true,
  );
};

export const getGovernanceOverview = async () => {
  if (isDemoMode()) return demoApi.getGovernanceOverview();
  const response = await postOrinAction('/api/governance/overview', {}, true);
  return response.json();
};

export const governanceAction = (path, body) => {
  if (isDemoMode()) {
    demoApi.governanceAction(path, body);
    return Promise.resolve();
  }
  return postOrinAction(`/api/governance${path}`, body, true);
};


export const getAttendancePass = async eventId => {
  if (isDemoMode()) {
    return {
      code: `orin-pass:demo-${eventId}`,
      qr: 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180"><rect width="180" height="180" fill="#ffffff"/><rect x="16" y="16" width="44" height="44" fill="#111827"/><rect x="24" y="24" width="28" height="28" fill="#ffffff"/><rect x="30" y="30" width="16" height="16" fill="#111827"/><rect x="120" y="16" width="44" height="44" fill="#111827"/><rect x="128" y="24" width="28" height="28" fill="#ffffff"/><rect x="134" y="30" width="16" height="16" fill="#111827"/><rect x="16" y="120" width="44" height="44" fill="#111827"/><rect x="24" y="128" width="28" height="28" fill="#ffffff"/><rect x="30" y="134" width="16" height="16" fill="#111827"/><rect x="76" y="76" width="28" height="28" fill="#6D28D9"/><text x="90" y="166" font-size="11" text-anchor="middle" fill="#111827" font-family="monospace">ORIN DEMO PASS</text></svg>'),
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    };
  }
  const response = await postOrinAction(`/api/attendance/${encodeURIComponent(eventId)}/pass`, {});
  return response.json();
};


export const requestAccountDeletion = () => postOrinAction('/api/account/deletion-request', {});

export const downloadAccountData = async () => {
  const response = await postOrinAction('/api/account/export', {});
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = 'orin-account-data.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

// ─────────────────────────────────────────────
// RECENTLY VIEWED TRACKING
// ─────────────────────────────────────────────

const RECENTLY_VIEWED_KEY = 'orin_recently_viewed';

export const getRecentlyViewedEntries = (userProfile) => {
  const fromProfile = Array.isArray(userProfile?.recentlyViewed) ? userProfile.recentlyViewed : [];
  if (fromProfile.length > 0) return fromProfile;
  try {
    const raw = localStorage.getItem(RECENTLY_VIEWED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const trackRecentlyViewed = async (userId, eventId) => {
  if (!eventId) return;
  const nowIso = new Date().toISOString();
  try {
    const raw = localStorage.getItem(RECENTLY_VIEWED_KEY);
    const current = raw ? JSON.parse(raw) : [];
    const filtered = (Array.isArray(current) ? current : []).filter((item) => item?.eventId !== eventId);
    const next = [{ eventId, viewedAt: nowIso }, ...filtered].slice(0, 10);
    localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
    if (userId && isDemoMode()) {
      const existing = demoApi.getUserProfile(userId)?.recentlyViewed || [];
      const merged = [
        { eventId, viewedAt: nowIso },
        ...existing.filter((item) => item?.eventId !== eventId),
      ].slice(0, 10);
      demoApi.updateUserProfile(userId, { recentlyViewed: merged });
      return;
    }
    if (userId) {
      const userRef = doc(db, 'users', userId);
      const snap = await getDoc(userRef);
      const existing = Array.isArray(snap.data()?.recentlyViewed) ? snap.data().recentlyViewed : [];
      const merged = [
        { eventId, viewedAt: nowIso },
        ...existing.filter((item) => item?.eventId !== eventId),
      ].slice(0, 10);
      await updateDoc(userRef, { recentlyViewed: merged, updatedAt: serverTimestamp() });
    }
  } catch {
    // Non-blocking telemetry
  }
};

let eventViewSessionId;

export const recordEventView = async (eventId) => {
  if (isDemoMode()) return;
  try {
    if (!eventViewSessionId) {
      try {
        eventViewSessionId = sessionStorage.getItem('orin-event-view-session') || crypto.randomUUID();
        sessionStorage.setItem('orin-event-view-session', eventViewSessionId);
      } catch {
        eventViewSessionId ||= crypto.randomUUID();
      }
    }
    await postOrinAction(`/api/event-publication/${encodeURIComponent(eventId)}/view`, { sessionId: eventViewSessionId });
  } catch {
    // Non-blocking
  }
};

// ─────────────────────────────────────────────
// COMMAND CENTER & GOVERNANCE HELPERS
// ─────────────────────────────────────────────

export const updateEventStatus = (eventId, status) => {
  if (isDemoMode()) {
    demoApi.updateEventStatus(eventId, status);
    return Promise.resolve();
  }
  return postOrinAction(`/api/event-publication/${encodeURIComponent(eventId)}/status`, { status }, true);
};

export const manageCoOrganizer = async (eventId, payload) => {
  if (isDemoMode()) return null;
  const response = await postOrinAction(
    `/api/event-publication/${encodeURIComponent(eventId)}/co-organizers`,
    payload,
    true,
  );
  return response.status === 204 ? null : response.json();
};

export const getEventDetailedMetrics = async (eventId) => {
  if (isDemoMode()) return demoApi.getEventDetailedMetrics(eventId);
  const response = await postOrinAction(`/api/event-metrics/${encodeURIComponent(eventId)}/details`, {}, true);
  return response.json();
};

export const bulkIssueCertificates = async (eventId, group = 'checked-in') => {
  if (isDemoMode()) return demoApi.bulkIssueCertificates(eventId);
  const response = await postOrinAction(
    `/api/credentials/${encodeURIComponent(eventId)}/bulk-issue`,
    { group },
    true,
  );
  return response.json();
};

export const toggleAnnouncementPin = async (eventId, announcementId, pinned) => {
  if (isDemoMode()) {
    demoApi.toggleAnnouncementPin(eventId, announcementId, pinned);
    return;
  }
  await updateDoc(doc(db, 'events', eventId, 'announcements', announcementId), { pinned: !pinned });
};

export const applyForCollegeAdmin = async (payload) => {
  if (isDemoMode()) return { status: 'Pending', collegeName: payload.collegeName };
  const response = await postOrinAction('/api/governance/college-admin/apply', payload);
  return response.json();
};

export const getMyCollegeAdminRequest = async (uid) => {
  if (!uid || isDemoMode()) return null;
  try {
    const snap = await getDoc(doc(db, 'collegeAdminRequests', uid));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch {
    return null;
  }
};

export const flagEventForModeration = async (eventId, reason) => {
  if (isDemoMode()) return { status: 'Open', reason };
  const response = await postOrinAction(`/api/governance/events/${encodeURIComponent(eventId)}/flag`, { reason });
  return response.json();
};
