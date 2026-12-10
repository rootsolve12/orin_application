// firebase/firestore.js
// Complete Firestore data layer — replaces all mock Node.js fetch() calls
import {
  collection,
  writeBatch,
  runTransaction,
  doc,
  getDoc,
  getDocs,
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
} from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL, getBlob } from 'firebase/storage';
import { getToken } from 'firebase/app-check';
import { appCheck, auth, db, storage } from './config';

// ─────────────────────────────────────────────
// USERS
// ─────────────────────────────────────────────

export const getUserProfile = async (uid) => {
  if (uid === auth.currentUser?.uid) {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  }
  const response = await postOrinAction(`/api/profiles/directory/${encodeURIComponent(uid)}`, {});
  return response.json();
};

export const getAllUsers = async () => {
  const response = await postOrinAction('/api/profiles/directory', {});
  return (await response.json()).users;
};

export const isUsernameUnique = async username => {
  const response = await postOrinAction('/api/profiles/username-availability', { username });
  return (await response.json()).available;
};

export const getUserProfileByUsername = async username => {
  const endpoint = import.meta.env.VITE_ORIN_API_URL;
  if (!username || !endpoint) return null;
  const response = await fetch(new URL(`/api/profiles/public/${encodeURIComponent(username)}`, endpoint));
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Unable to load this portfolio.');
  return response.json();
};

export const updateUserProfile = async (uid, data) => {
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
  const q = query(
    collection(db, 'events'),
    where('status', 'in', ['Active', 'Published']),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

/** Fetch a single event */
export const getEvent = async (eventId) => {
  const snap = await getDoc(doc(db, 'events', eventId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

/** Read organizer-defined rounds. Legacy events retain their original labels. */
export async function getEventRounds(event) {
  if (event.roundSchemaVersion !== 1) {
    return (event.rounds ?? []).filter(name => typeof name === 'string').map((name, index) => ({
      id: `legacy-${index}`, name, type: name === 'Assessment' ? 'Quiz' : name,
    }));
  }
  const rounds = await getDocs(query(collection(db, 'events', event.id, 'rounds'), orderBy('position')));
  return rounds.docs.map(round => ({ ...round.data(), id: round.id }));
}

/** Fetch owned events and events accepted as a co-organizer. */
export const getOrganizerEvents = async organizerId => {
  const events = collection(db, 'events');
  const { claims } = await auth.currentUser.getIdTokenResult();
  const [owned, shared] = await Promise.all([
    getDocs(query(events, where('organizerId', '==', organizerId), orderBy('createdAt', 'desc'))),
    claims.verifiedInstitution ? getDocs(query(events, where('collaboratorIds', 'array-contains', organizerId),
      where('institutionScope', '==', claims.verifiedInstitution))) : null,
  ]);
  return [...owned.docs, ...(shared?.docs ?? [])].map(item => ({ ...item.data(), id: item.id }))
    .sort((first, second) => (second.createdAt?.toMillis?.() ?? 0) - (first.createdAt?.toMillis?.() ?? 0));
};

export async function eventCollaboratorAction(path, body = {}) {
  const response = await postOrinAction(`/api/event-collaborators${path}`, body, true);
  return response.status === 204 ? null : response.json();
}

/** Create a new event */
export const createEvent = async (organizerId, eventData) => {
  const { claims } = await auth.currentUser.getIdTokenResult();
  const { roundDefinitions = [], ...fields } = eventData;
  const ref = doc(collection(db, 'events'));
  const batch = writeBatch(db);
  batch.set(ref, {
    ...fields,
    organizerId,
    institutionScope: claims.verifiedInstitution ?? null,
    currentRoundIndex: 0,
    rounds: [],
    roundSchemaVersion: 1,
    registeredCount: 0,
    status: 'Draft',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  for (const [position, round] of roundDefinitions.entries()) {
    const { id, ...definition } = round;
    batch.set(doc(ref, 'rounds', id), { ...definition, position });
  }
  await batch.commit();
  return ref.id;
};

/** Update a draft and replace its changed round documents together. */
export async function saveEventDraft(eventId, originalRounds, draft) {
  const { roundDefinitions, ...fields } = draft;
  const eventRef = doc(db, 'events', eventId);
  const batch = writeBatch(db);
  batch.update(eventRef, { ...fields, updatedAt: serverTimestamp() });
  const retained = new Set(roundDefinitions.map(round => round.id));
  for (const round of originalRounds) {
    if (!retained.has(round.id)) batch.delete(doc(eventRef, 'rounds', round.id));
  }
  for (const [position, { id, ...round }] of roundDefinitions.entries()) {
    batch.set(doc(eventRef, 'rounds', id), { ...round, position });
  }
  await batch.commit();
}

/** Update event data */
export const updateEvent = async (eventId, data) => {
  await updateDoc(doc(db, 'events', eventId), {
    ...data,
    updatedAt: serverTimestamp(),
  });
};

/** Advance event to next round */
export const advanceEventRound = async (eventId, expectedIndex) => {
  const event = doc(db, 'events', eventId);
  await runTransaction(db, async transaction => {
    const snapshot = await transaction.get(event);
    const data = snapshot.data();
    const current = data?.currentRoundIndex ?? 0;
    if (current !== expectedIndex) throw new Error('The round has already changed. Refresh the event.');
    if (!['Active', 'Published'].includes(data?.status) || current >= (data.rounds?.length ?? 0) - 1) {
      throw new Error('There is no next round for this event.');
    }
    transaction.update(event, { currentRoundIndex: current + 1, updatedAt: serverTimestamp() });
  });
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
export const registerForEvent = (eventId, registrationData) =>
  postOrinAction(`/api/firebase-registrations/${encodeURIComponent(eventId)}`, {
    registrationData,
    consent: true,
  });

export const getEventMetrics = async eventId => {
  const response = await postOrinAction(`/api/event-metrics/${encodeURIComponent(eventId)}`, {}, true);
  return response.json();
};

export const getEventTrends = async eventId => {
  const response = await postOrinAction(`/api/event-metrics/${encodeURIComponent(eventId)}/trends`, {}, true);
  return response.json();
};

export async function recordEventView(eventId) {
  const response = await postOrinAction(`/api/event-publication/${encodeURIComponent(eventId)}/view`, {}, true);
  return (await response.json()).views;
}

export const checkEventReadiness = async event => {
  const response = await postOrinAction('/api/event-publication/check', event, true);
  return (await response.json()).issues;
};

export const publishEvent = eventId =>
  postOrinAction(`/api/event-publication/${encodeURIComponent(eventId)}/publish`, {}, true);

export const cancelRegistration = eventId =>
  postOrinAction(`/api/firebase-registrations/${encodeURIComponent(eventId)}/cancel`, {});

/** Get registrations for an event (organizer view) */
export const getEventRegistrations = async (eventId) => {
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
  const userDoc = await getDoc(doc(db, 'users', userId));
  if (!userDoc.exists()) return [];
  const eventIds = userDoc.data().registeredEvents || [];
  if (eventIds.length === 0) return [];
  const events = await Promise.all(eventIds.map((id) => getEvent(id)));
  return events.filter(Boolean);
};

/** Get a single registration for an event */
export const getEventRegistration = async (eventId, userId) => {
  const snap = await getDoc(doc(db, 'events', eventId, 'registrations', userId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

/** Get user certificate for an event */
export const getUserCertificateForEvent = async (eventId, userId) => {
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
export const updateRegistrationStatuses = async (eventId, userIds, status) => {
  const response = await postOrinAction(
    `/api/registration-review/${encodeURIComponent(eventId)}/bulk-decisions`,
    { userIds, status }, true,
  );
  return (await response.json()).results;
};

export const updateRegistrationStatus = (eventId, userId, status) =>
  postOrinAction(
    `/api/registration-review/${encodeURIComponent(eventId)}/${encodeURIComponent(userId)}`,
    { status },
    true,
  );

// ─────────────────────────────────────────────
// SUBMISSIONS
// ─────────────────────────────────────────────

/** Save a draft or final submission through the trusted API. */
export const submitProject = (eventId, submissionData) =>
  postOrinAction(`/api/projects/${encodeURIComponent(eventId)}`, submissionData);

/** Prefer authored round records while preserving drafts created before round scoping. */
export async function getRoundSubmission(eventId, uid, roundId) {
  const projects = collection(db, 'events', eventId, 'submissions');
  const legacy = await getDoc(doc(projects, uid));
  if (!roundId || (legacy.exists() && legacy.get('roundId') === roundId)) {
    return legacy.exists() ? legacy.data() : null;
  }
  const current = await getDoc(doc(projects, `${uid}~${roundId}`));
  return current.exists() ? current.data() : null;
}

/** Upload project content without creating a public download link. */
export const uploadSubmissionFile = (eventId, userId, file, onProgress, roundId) => {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-150);
  const path = `submissions/${eventId}/${userId}/${roundId ? `rounds/${roundId}/` : ''}${crypto.randomUUID()}_${safeName}`;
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

/** Get all submissions for an event (organizer/judge view) */
export const getEventSubmissions = async (eventId) => {
  const snap = await getDocs(collection(db, 'events', eventId, 'submissions'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

/** Save a verified organizer's evaluation. */
export const evaluateSubmission = (eventId, userId, evaluation) =>
  postOrinAction(
    `/api/projects/${encodeURIComponent(eventId)}/${encodeURIComponent(userId)}/evaluate`,
    evaluation,
    true,
  );

export const publishEventResults = eventId =>
  postOrinAction(`/api/projects/${encodeURIComponent(eventId)}/publish-results`, {}, true);

export const getEventResult = async (eventId, uid) => {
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
  await addDoc(collection(db, 'teams', teamId, 'messages'), {
    userId,
    displayName,
    text,
    timestamp: serverTimestamp(),
  });
};

/** Subscribe to team messages (real-time) */
export const subscribeToTeamMessages = (teamId, callback) => {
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
  await updateDoc(doc(db, 'users', userId, 'notifications', notificationId), {
    read: true,
  });
};

/** Delete a notification */
export const deleteNotification = async (userId, notificationId) => {
  await deleteDoc(doc(db, 'users', userId, 'notifications', notificationId));
};

// ─────────────────────────────────────────────
// COMMUNITIES / ANNOUNCEMENTS
// ─────────────────────────────────────────────

/** Post an announcement in an event community */
export const postAnnouncement = async (eventId, organizerId, message, pinned = false) => {
  await addDoc(collection(db, 'events', eventId, 'announcements'), {
    organizerId,
    message,
    pinned,
    createdAt: serverTimestamp(),
  });
};

/** Get announcements for an event */
export const getAnnouncements = async (eventId) => {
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
export const checkInParticipant = (eventId, userId) =>
  postOrinAction(
    `/api/registration-review/${encodeURIComponent(eventId)}/${encodeURIComponent(userId)}`,
    { action: 'check-in' },
    true,
  );

/** Post an emergency alert for an event */
export const addEmergencyAlert = async (eventId, message) => {
  await addDoc(collection(db, 'events', eventId, 'emergencies'), {
    message,
    createdAt: serverTimestamp()
  });
};

/** Subscribe to emergencies for an event */
export const subscribeToEmergencies = (eventId, callback) => {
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
  const userDoc = await getDoc(doc(db, 'users', userId));
  if (!userDoc.exists()) return [];
  const eventIds = userDoc.data().savedEvents || [];
  if (eventIds.length === 0) return [];
  const events = await Promise.all(eventIds.map((id) => getEvent(id)));
  return events.filter(Boolean);
};



export const assignProjectEvaluator = (eventId, userId, email) =>
  postOrinAction(`/api/projects/${encodeURIComponent(eventId)}/${encodeURIComponent(userId)}/assign`, { email }, true);

export const getEvaluationQueue = async () => {
  const response = await postOrinAction('/api/projects/evaluator/queue', {}, true);
  return (await response.json()).assignments;
};

export const submitAssignedEvaluation = (eventId, submissionUid, evaluation) =>
  postOrinAction(
    `/api/projects/evaluator/${encodeURIComponent(eventId)}/${encodeURIComponent(submissionUid)}`,
    evaluation,
    true,
  );

export const getGovernanceOverview = async (college = '') => {
  const response = await postOrinAction('/api/governance/overview', { college }, true);
  return response.json();
};

export const governanceAction = (path, body) => postOrinAction(`/api/governance${path}`, body, true);


export const getAttendancePass = async eventId => {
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
