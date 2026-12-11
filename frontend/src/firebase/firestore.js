// firebase/firestore.js
// Complete Firestore data layer — replaces all mock Node.js fetch() calls
import {
  collection,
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
  collectionGroup,
  writeBatch,
} from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { db, storage } from './config';

// ─────────────────────────────────────────────
// USERS
// ─────────────────────────────────────────────

export const getUserProfile = async (uid) => {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

/** Get all users in the system (for search indexing) */
export const getAllUsers = async () => {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

/** Check if a username is unique */
export const isUsernameUnique = async (username) => {
  if (!username) return false;
  const q = query(collection(db, 'users'), where('username', '==', username.trim().toLowerCase()));
  const snap = await getDocs(q);
  return snap.empty;
};

/** Get user profile details by username */
export const getUserProfileByUsername = async (username) => {
  if (!username) return null;
  const q = query(collection(db, 'users'), where('username', '==', username.trim().toLowerCase()));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const docSnap = snap.docs[0];
  return { id: docSnap.id, ...docSnap.data() };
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

/** Fetch events created by a specific organizer */
export const getOrganizerEvents = async (organizerId) => {
  const q = query(
    collection(db, 'events'),
    where('organizerId', '==', organizerId),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

/** Create a new event */
export const createEvent = async (organizerId, eventData) => {
  const ref = await addDoc(collection(db, 'events'), {
    ...eventData,
    organizerId,
    currentRoundIndex: 0,
    rounds: [
      'Registration', 'Screening', 'Assessment',
      'Submission', 'Review', 'Shortlisting',
      'Final', 'Results', 'Certification',
    ],
    registeredCount: 0,
    viewCount: 0,
    status: eventData.status || 'published',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
};

/** Update event data */
export const updateEvent = async (eventId, data) => {
  await updateDoc(doc(db, 'events', eventId), {
    ...data,
    updatedAt: serverTimestamp(),
  });
};

/** Advance event to next round */
export const advanceEventRound = async (eventId) => {
  await updateDoc(doc(db, 'events', eventId), {
    currentRoundIndex: increment(1),
    updatedAt: serverTimestamp(),
  });
};

// ─────────────────────────────────────────────
// REGISTRATIONS
// ─────────────────────────────────────────────

/** Register a user for an event */
export const registerForEvent = async (eventId, userId, formData = {}) => {
  const eventRef = doc(db, 'events', eventId);
  const regRef = doc(db, 'events', eventId, 'registrations', userId);

  const existingReg = await getDoc(regRef);
  if (existingReg.exists()) throw new Error('Already registered');

  await setDoc(regRef, {
    userId,
    eventId,
    status: 'Approved',
    formData,
    registeredAt: serverTimestamp(),
  });

  // Increment event registered count
  await updateDoc(eventRef, { registeredCount: increment(1) });

  // Add to user's registered events list
  await updateDoc(doc(db, 'users', userId), {
    registeredEvents: arrayUnion(eventId),
  });
};

/** Get registrations for an event (organizer view) */
export const getEventRegistrations = async (eventId) => {
  const snap = await getDocs(collection(db, 'events', eventId, 'registrations'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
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
export const updateRegistrationStatus = async (eventId, userId, status) => {
  await updateDoc(doc(db, 'events', eventId, 'registrations', userId), {
    status,
    updatedAt: serverTimestamp(),
  });
};

// ─────────────────────────────────────────────
// SUBMISSIONS
// ─────────────────────────────────────────────

/** Submit a project (link-based) */
export const submitProject = async (eventId, userId, submissionData) => {
  const subRef = doc(db, 'events', eventId, 'submissions', userId);
  await setDoc(subRef, {
    userId,
    eventId,
    ...submissionData,
    status: 'Submitted',
    submittedAt: serverTimestamp(),
    versions: [{ ...submissionData, timestamp: new Date().toISOString() }],
  });
};

/** Upload a file to Firebase Storage and return download URL */
export const uploadSubmissionFile = async (eventId, userId, file, onProgress) => {
  const path = `submissions/${eventId}/${userId}/${Date.now()}_${file.name}`;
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

/** Get all submissions for an event (organizer/judge view) */
export const getEventSubmissions = async (eventId) => {
  const snap = await getDocs(collection(db, 'events', eventId, 'submissions'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

/** Save evaluation/rubric score */
export const evaluateSubmission = async (eventId, userId, evaluation) => {
  await updateDoc(doc(db, 'events', eventId, 'submissions', userId), {
    ...evaluation,
    status: evaluation.isShortlisted ? 'Shortlisted' : 'Evaluated',
    evaluatedAt: serverTimestamp(),
  });
};

// ─────────────────────────────────────────────
// TEAMS
// ─────────────────────────────────────────────

/** Get a team by id */
export const getTeam = async (teamId) => {
  const snap = await getDoc(doc(db, 'teams', teamId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

/** Get all teams associated with a specific event */
export const getEventTeams = async (eventId) => {
  const q = query(collection(db, 'teams'), where('eventId', '==', eventId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

/** Create a new team */
export const createTeam = async (leaderId, teamName, eventId) => {
  const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();
  const ref = doc(collection(db, 'teams'));
  await setDoc(ref, {
    name: teamName,
    leaderId,
    eventId: eventId || null,
    memberIds: [leaderId],
    inviteCode,
    tasks: [],
    links: [],
    vault: [],
    createdAt: serverTimestamp(),
  });
  await setDoc(doc(db, 'users', leaderId), { teamId: ref.id }, { merge: true });
  return { id: ref.id, inviteCode };
};

/** Join a team via invite code */
export const joinTeam = async (userId, inviteCode) => {
  const q = query(collection(db, 'teams'), where('inviteCode', '==', inviteCode));
  const snap = await getDocs(q);
  if (snap.empty) throw new Error('Invalid invite code');
  const teamDoc = snap.docs[0];
  await updateDoc(doc(db, 'teams', teamDoc.id), {
    memberIds: arrayUnion(userId),
  });
  await setDoc(doc(db, 'users', userId), { teamId: teamDoc.id }, { merge: true });
  return { id: teamDoc.id, ...teamDoc.data() };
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

export const disbandTeam = async (teamId) => {
  const teamRef = doc(db, 'teams', teamId);
  const teamSnap = await getDoc(teamRef);
  if (!teamSnap.exists()) return;
  const memberIds = teamSnap.data().memberIds || [];
  
  // Remove teamId reference from all members
  await Promise.all(
    memberIds.map(id => setDoc(doc(db, 'users', id), { teamId: null }, { merge: true }))
  );
  
  // Delete the team document
  await deleteDoc(teamRef);
};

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

/** Add a notification to a user's subcollection */
export const addNotification = async (userId, notification) => {
  await addDoc(collection(db, 'users', userId, 'notifications'), {
    ...notification,
    read: false,
    createdAt: serverTimestamp(),
  });
};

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

/** Issue a certificate for a user */
export const issueCertificate = async (eventId, userId, eventTitle, participantName) => {
  const certId = `ORIN-${new Date().getFullYear()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  await setDoc(doc(db, 'certificates', certId), {
    certId,
    eventId,
    userId,
    eventTitle,
    participantName,
    issuedAt: serverTimestamp(),
    verified: true,
  });
  await updateDoc(doc(db, 'users', userId), {
    certificates: increment(1),
    earnedCertificates: arrayUnion(certId),
  });
  await addNotification(userId, { type: 'certificate_issued', title: 'Certificate issued', message: `Your certificate for ${eventTitle} is ready.`, eventId });
  return certId;
};

/** Verify a certificate */
export const verifyCertificate = async (certId) => {
  const snap = await getDoc(doc(db, 'certificates', certId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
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
export const leaveTeam = async (userId, teamId) => {
  await updateDoc(doc(db, 'teams', teamId), {
    memberIds: arrayRemove(userId),
    updatedAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'users', userId), {
    teamId: null,
    updatedAt: serverTimestamp(),
  });
};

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
export const checkInParticipant = async (eventId, userId) => {
  await updateDoc(doc(db, 'events', eventId, 'registrations', userId), {
    checkedIn: true,
    checkedInAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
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




// ─────────────────────────────────────────────
// PHASE 1 — EVENT LIFECYCLE, ROUNDS SUBCOLLECTION, STRUCTURED FIELDS, VIEWS
// ─────────────────────────────────────────────

export const EVENT_STATUSES = ['draft', 'pending_approval', 'published', 'registration_closed', 'in_progress', 'completed', 'archived'];

/** Allowed transitions for the organizer Edit / Publish / Archive flow */
export const STATUS_TRANSITIONS = {
  draft: ['pending_approval', 'published'],
  pending_approval: ['draft', 'published'],
  published: ['registration_closed', 'draft', 'archived'],
  registration_closed: ['in_progress', 'published'],
  in_progress: ['completed'],
  completed: ['archived'],
  archived: [],
};

/** Normalise legacy statuses ('Active', 'Closed', …) to the lifecycle enum */
export const normalizeStatus = (status) => {
  if (!status) return 'draft';
  const s = String(status).toLowerCase().replace(/\s+/g, '_');
  if (EVENT_STATUSES.includes(s)) return s;
  if (s === 'active' || s === 'open') return 'published';
  if (s === 'closed') return 'registration_closed';
  return 'published';
};

export const transitionEventStatus = async (eventId, from, to, actorId) => {
  const current = normalizeStatus(from);
  if (!(STATUS_TRANSITIONS[current] || []).includes(to)) {
    throw new Error(`Cannot move an event from ${current} to ${to}`);
  }
  await updateEvent(eventId, { status: to });
  if (actorId) await logAudit({ actorId, action: 'event.status_change', targetType: 'event', targetId: eventId, meta: { from: current, to } });
};

/** Rounds subcollection: events/{eventId}/rounds/{roundId} */
export const getEventRounds = async (eventId) => {
  const snap = await getDocs(query(collection(db, 'events', eventId, 'rounds'), orderBy('order', 'asc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const saveEventRound = async (eventId, round) => {
  const { id, ...data } = round;
  if (id) {
    await setDoc(doc(db, 'events', eventId, 'rounds', id), data, { merge: true });
    return id;
  }
  const r = await addDoc(collection(db, 'events', eventId, 'rounds'), { ...data, createdAt: serverTimestamp() });
  return r.id;
};

export const deleteEventRound = async (eventId, roundId) => {
  await deleteDoc(doc(db, 'events', eventId, 'rounds', roundId));
};

/** Persist a new ordering: roundIds in desired order */
export const reorderEventRounds = async (eventId, roundIds) => {
  const batch = writeBatch(db);
  roundIds.forEach((rid, i) => batch.update(doc(db, 'events', eventId, 'rounds', rid), { order: i }));
  await batch.commit();
};

/** Rounds for an event, falling back to the legacy string[] on the event doc */
export const getRoundsWithFallback = async (event) => {
  const sub = await getEventRounds(event.id);
  if (sub.length) return sub;
  return (event.rounds || []).map((name, i) => ({ id: `legacy-${i}`, name, type: 'stage', order: i, legacy: true }));
};

/** Increment the view counter once per browser session per event */
export const incrementViewOnce = async (eventId) => {
  const key = `orin_viewed_${eventId}`;
  if (sessionStorage.getItem(key)) return;
  sessionStorage.setItem(key, '1');
  try { await updateDoc(doc(db, 'events', eventId), { viewCount: increment(1) }); } catch { /* non-fatal */ }
};

/** Recently viewed: capped list on users/{uid}.recentlyViewed */
export const trackRecentlyViewed = async (uid, eventId, cap = 12) => {
  const snap = await getDoc(doc(db, 'users', uid));
  const prev = (snap.exists() && snap.data().recentlyViewed) || [];
  const next = [eventId, ...prev.filter((x) => x !== eventId)].slice(0, cap);
  await updateDoc(doc(db, 'users', uid), { recentlyViewed: next });
};

export const getEventsByIds = async (ids = []) => {
  const docs = await Promise.all(ids.map((i) => getEvent(i)));
  return docs.filter(Boolean);
};

/** My Rounds aggregate: upcoming round deadlines across registered events, soonest first */
export const getMyRounds = async (userId) => {
  const regs = await getUserRegistrations(userId);
  const out = [];
  await Promise.all(regs.map(async (r) => {
    const eventId = r.eventId || r.id;
    const ev = await getEvent(eventId);
    if (!ev) return;
    const rounds = await getEventRounds(eventId);
    rounds.forEach((rd) => {
      const end = rd.endDate || rd.cutoff;
      if (end) out.push({ ...rd, eventId, eventTitle: ev.title, deadline: end });
    });
  }));
  return out.filter((r) => new Date(r.deadline) >= new Date()).sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
};

/** Clone event structure into a new draft with dates cleared */
export const duplicateEvent = async (eventId, organizerId) => {
  const src = await getEvent(eventId);
  if (!src) throw new Error('Event not found');
  const { id, createdAt, updatedAt, registeredCount, viewCount, startDate, endDate, deadline, ...rest } = src;
  const newRef = await addDoc(collection(db, 'events'), {
    ...rest, title: `${src.title} (Copy)`, organizerId, status: 'draft',
    registeredCount: 0, viewCount: 0, currentRoundIndex: 0,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  const rounds = await getEventRounds(eventId);
  await Promise.all(rounds.map(({ id: _rid, startDate: _s, endDate: _e, cutoff: _c, ...rd }) =>
    addDoc(collection(db, 'events', newRef.id, 'rounds'), { ...rd, createdAt: serverTimestamp() })));
  return newRef.id;
};

/** Co-organizer invites scoped to one event */
export const inviteCoOrganizer = async (eventId, email, invitedBy) => {
  await addDoc(collection(db, 'events', eventId, 'coOrganizers'), {
    email: email.trim().toLowerCase(), status: 'invited', invitedBy, role: 'co-organizer', createdAt: serverTimestamp(),
  });
};
export const getCoOrganizers = async (eventId) => {
  const snap = await getDocs(collection(db, 'events', eventId, 'coOrganizers'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};
export const removeCoOrganizer = async (eventId, id) => deleteDoc(doc(db, 'events', eventId, 'coOrganizers', id));

/** Drop-off funnel computed from registrations + submissions */
export const computeFunnel = (registrations = [], submissions = []) => {
  const approved = registrations.filter((r) => r.status === 'Approved' || r.status === 'approved');
  const submittedIds = new Set(submissions.map((s) => s.userId));
  const shortlisted = submissions.filter((s) => s.evaluation?.status === 'Shortlisted' || s.status === 'Shortlisted');
  const completed = registrations.filter((r) => r.checkedIn || r.completed);
  return [
    { stage: 'Registered', value: registrations.length },
    { stage: 'Approved', value: approved.length },
    { stage: 'Submitted', value: submittedIds.size },
    { stage: 'Shortlisted', value: shortlisted.length },
    { stage: 'Completed', value: completed.length },
  ];
};

// ─────────────────────────────────────────────
// PHASE 4/5 — ADMIN, AUDIT, MODERATION
// ─────────────────────────────────────────────

export const logAudit = async ({ actorId, action, targetType, targetId, meta = {} }) => {
  await addDoc(collection(db, 'auditLogs'), { actorId, action, targetType, targetId, meta, createdAt: serverTimestamp() });
};
export const getAuditLogs = async (max = 200) => {
  const snap = await getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(max)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

/** Organizer requests (college-scoped when collegeId is given) */
export const getOrganizerRequests = async (collegeId) => {
  const base = collection(db, 'organizerRequests');
  const snap = await getDocs(collegeId ? query(base, where('collegeId', '==', collegeId)) : base);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};
// Privileged actions are enforced by Firestore security rules (no paid backend needed) and audited.
export const resolveOrganizerRequest = async (reqId, status, actorId, userId, collegeId) => {
  await updateDoc(doc(db, 'organizerRequests', reqId), { status, resolvedBy: actorId, resolvedAt: serverTimestamp() });
  if (status === 'approved' && userId) {
    await updateDoc(doc(db, 'users', userId), { role: 'organizer', ...(collegeId ? { collegeId } : {}) });
  }
  await logAudit({ actorId, action: `organizer_request.${status}`, targetType: 'organizerRequest', targetId: reqId });
};
export const getCollegeOrganizers = async (collegeId) => {
  const snap = await getDocs(query(collection(db, 'users'), where('role', '==', 'organizer'), where('collegeId', '==', collegeId)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};
export const revokeOrganizer = async (userId, actorId, collegeId) => {
  await updateDoc(doc(db, 'users', userId), { role: 'participant', ...(collegeId ? { collegeId } : {}) });
  await logAudit({ actorId, action: 'organizer.revoked', targetType: 'user', targetId: userId });
};
export const getCollegeEvents = async (collegeId) => {
  const snap = await getDocs(query(collection(db, 'events'), where('collegeId', '==', collegeId)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};
export const getColleges = async () => {
  const snap = await getDocs(collection(db, 'colleges'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};
export const setCollegeSuspended = async (collegeId, suspended, actorId) => {
  await updateDoc(doc(db, 'colleges', collegeId), { suspended });
  await logAudit({ actorId, action: suspended ? 'college.suspended' : 'college.unsuspended', targetType: 'college', targetId: collegeId });
};
export const getFlaggedEvents = async () => {
  const snap = await getDocs(query(collection(db, 'events'), where('flagged', '==', true)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};
export const moderateEvent = async (eventId, action, actorId) => {
  const patch = action === 'dismiss' ? { flagged: false, flagReason: null } : { flagged: false, status: 'draft' };
  await updateEvent(eventId, patch);
  await logAudit({ actorId, action: `event.flag_${action}`, targetType: 'event', targetId: eventId });
};
export const getAllRegistrationsCount = async () => {
  const snap = await getDocs(collectionGroup(db, 'registrations'));
  return snap.size;
};

/** Events visible to students: drafts, pending and archived stay hidden */
export const isPublicEvent = (e) => ['published', 'registration_closed', 'in_progress', 'completed'].includes(normalizeStatus(e.status)) && !e.flagged;


// ─────────────────────────────────────────────
// NOTIFICATIONS WITHOUT A SERVER (free plan)
// ─────────────────────────────────────────────

/** Notify every approved participant of an event (e.g. results published) */
export const notifyEventParticipants = async (eventId, notification) => {
  const regs = await getEventRegistrations(eventId);
  await Promise.all(regs.filter((r) => String(r.status).toLowerCase() === 'approved')
    .map((r) => addNotification(r.userId, { ...notification, eventId })));
};

export const publishResults = async (eventId, title) => {
  await updateEvent(eventId, { resultsPublished: true });
  await notifyEventParticipants(eventId, { type: 'results_published', title: 'Results are out', message: `Results for ${title} have been published.` });
};

/**
 * Runs when a student opens the app: creates "round opened" and "deadline in 24h" notifications
 * for their registered events. Deterministic IDs make it idempotent, so no duplicates.
 */
export const syncRoundReminders = async (userId) => {
  const regs = await getUserRegistrations(userId);
  const now = Date.now();
  await Promise.all(regs.map(async (r) => {
    const eventId = r.eventId || r.id;
    const [ev, rounds] = await Promise.all([getEvent(eventId), getEventRounds(eventId)]);
    if (!ev) return;
    for (const rd of rounds) {
      const start = rd.startDate && new Date(rd.startDate).getTime();
      const end = rd.endDate && new Date(rd.endDate).getTime();
      const put = (key, n) => setDoc(doc(db, 'users', userId, 'notifications', key), { ...n, eventId, read: false, createdAt: serverTimestamp() }, { merge: false }).catch(() => {});
      const exists = async (key) => (await getDoc(doc(db, 'users', userId, 'notifications', key))).exists();
      if (start && start <= now && (!end || end > now)) {
        const k = `open-${eventId}-${rd.id}`;
        if (!(await exists(k))) await put(k, { type: 'round_opened', title: 'Round opened', message: `${rd.name} is now open for ${ev.title}.` });
      }
      if (end && end > now && end - now <= 864e5) {
        const k = `due24-${eventId}-${rd.id}`;
        if (!(await exists(k))) await put(k, { type: 'deadline_24h', title: 'Deadline in 24 hours', message: `${rd.name} for ${ev.title} closes within 24 hours.` });
      }
    }
  }));
};
