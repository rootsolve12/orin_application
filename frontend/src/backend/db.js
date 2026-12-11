// Data layer on Supabase (Postgres). Function names match the previous Firestore layer so pages are unchanged.
import { supabase } from './supabase';

// ───────────── helpers ─────────────
export class Stamp {
  constructor(iso) { this.iso = iso; const t = new Date(iso).getTime(); this.seconds = Math.floor(t / 1000); this.nanoseconds = 0; }
  toDate() { return new Date(this.iso); }
  toMillis() { return new Date(this.iso).getTime(); }
  toISOString() { return this.iso; }
}
const ts = (iso) => (iso ? new Stamp(iso) : null);
const nowIso = () => new Date().toISOString();
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const one = async (q) => { const { data, error } = await q.maybeSingle(); if (error) throw new Error(error.message); return data; };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const currentUid = async () => (await supabase.auth.getUser()).data.user?.id;

const stripUndefined = (o) => JSON.parse(JSON.stringify(o ?? {}));

/** Merge a patch into a jsonb `data` column (read-modify-write). */
async function patchData(table, match, patch, extra = {}) {
  let q = supabase.from(table).select('data');
  Object.entries(match).forEach(([k, v]) => { q = q.eq(k, v); });
  const row = await one(q);
  if (!row) throw new Error('Record not found');
  const next = { ...(row.data || {}), ...stripUndefined(patch) };
  Object.keys(next).forEach((k) => { if (next[k] === null && patch[k] === null) delete next[k]; });
  let u = supabase.from(table).update({ data: next, ...extra });
  Object.entries(match).forEach(([k, v]) => { u = u.eq(k, v); });
  must(await u);
  return next;
}

// ───────────── mappers ─────────────
const mapProfile = (r) => r && ({ ...r.data, id: r.id, uid: r.id, role: r.role, collegeId: r.college_id || r.data?.collegeId, username: r.username || r.data?.username, createdAt: ts(r.created_at), updatedAt: ts(r.updated_at) });
const mapEvent = (r) => r && ({
  ...r.data, id: r.id, organizerId: r.organizer_id, collegeId: r.college_id, status: r.status, flagged: r.flagged,
  registeredCount: r.registered_count, viewCount: r.view_count, currentRoundIndex: r.current_round_index,
  createdAt: ts(r.created_at), updatedAt: ts(r.updated_at),
});
const EVENT_COLS = { organizerId: 'organizer_id', collegeId: 'college_id', status: 'status', flagged: 'flagged', registeredCount: 'registered_count', viewCount: 'view_count', currentRoundIndex: 'current_round_index' };
const splitEvent = (obj) => {
  const cols = {}; const data = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (['id', 'createdAt', 'updatedAt'].includes(k)) return;
    if (EVENT_COLS[k]) cols[EVENT_COLS[k]] = v; else if (v !== undefined) data[k] = v;
  });
  return { cols, data };
};
const mapReg = (r) => r && ({ ...r.data, id: r.user_id, userId: r.user_id, eventId: r.event_id, status: r.status, checkedIn: r.checked_in, checkedInAt: ts(r.checked_in_at), registeredAt: ts(r.registered_at), updatedAt: ts(r.updated_at) });
const mapSub = (r) => r && ({ ...r.data, ...(r.evaluation || {}), evaluation: r.evaluation || undefined, id: r.user_id, userId: r.user_id, eventId: r.event_id, status: r.status, submittedAt: ts(r.submitted_at), evaluatedAt: ts(r.evaluated_at) });
const mapTeam = (r) => r && ({ ...r.data, id: r.id, leaderId: r.leader_id, eventId: r.event_id, inviteCode: r.invite_code, memberIds: r.member_ids || [], createdAt: ts(r.created_at), updatedAt: ts(r.updated_at) });
const mapMsg = (r) => ({ id: r.id, userId: r.user_id, displayName: r.display_name, text: r.text, timestamp: ts(r.created_at) });
const mapNotif = (r) => ({ id: r.id, userId: r.user_id, type: r.type, title: r.title, message: r.message, eventId: r.event_id, read: r.read, createdAt: ts(r.created_at) });
const mapCert = (r) => r && ({ ...r.data, id: r.id, certId: r.id, userId: r.user_id, eventId: r.event_id, issuedAt: ts(r.issued_at) });
const mapComm = (r) => ({ ...r.data, id: r.id, memberIds: r.member_ids || [], membersCount: r.members_count, createdAt: ts(r.created_at) });
const mapAch = (r) => ({ ...r.data, id: r.id, userId: r.user_id, createdAt: ts(r.created_at), updatedAt: ts(r.updated_at) });
const mapRound = (r) => ({ ...r.data, id: r.id, eventId: r.event_id, order: r.ord });
const mapAudit = (r) => ({ id: r.id, actorId: r.actor_id, action: r.action, targetType: r.target_type, targetId: r.target_id, meta: r.meta, createdAt: ts(r.created_at) });
const mapCollege = (r) => ({ ...r.data, id: r.id, name: r.name, adminEmail: r.admin_email, suspended: r.suspended });
const mapReq = (r) => ({ ...r.data, id: r.id, userId: r.user_id, collegeId: r.college_id, type: r.type, name: r.name, status: r.status, createdAt: ts(r.created_at) });

/** Subscribe to a table filter with an initial fetch; callback receives mapped rows */
function live(channelName, table, filter, fetchRows) {
  let alive = true;
  const run = () => fetchRows().then((rows) => alive && rows).then((rows) => rows && cbRef.current(rows)).catch(() => {});
  const cbRef = { current: () => {} };
  const api = {
    start(cb) {
      cbRef.current = cb; run();
      const ch = supabase.channel(`${channelName}-${uuid()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }, run).subscribe();
      return () => { alive = false; supabase.removeChannel(ch); };
    },
  };
  return api;
}

// ───────────── USERS ─────────────
export const getUserProfile = async (uid) => mapProfile(await one(supabase.from('profiles').select('*').eq('id', uid)));
export const getAllUsers = async () => must(await supabase.from('profiles').select('*')).map(mapProfile);
export const isUsernameUnique = async (username) => {
  if (!username) return false;
  const { data } = await supabase.from('profiles').select('id').ilike('username', username.trim()).limit(1);
  return !data?.length;
};
export const getUserProfileByUsername = async (username) => {
  if (!username) return null;
  return mapProfile(await one(supabase.from('profiles').select('*').ilike('username', username.trim()).limit(1)));
};
export const updateUserProfile = async (uid, data) => {
  const { role, collegeId, username, ...rest } = data;
  const extra = {};
  if (role !== undefined) extra.role = role;
  if (collegeId !== undefined) extra.college_id = collegeId;
  if (username !== undefined) extra.username = username ? String(username).trim().toLowerCase() : null;
  const clean = { ...rest }; delete clean.id; delete clean.uid; delete clean.createdAt; delete clean.updatedAt;
  await patchData('profiles', { id: uid }, clean, extra);
};
const patchArray = async (uid, key, fn) => {
  const p = await one(supabase.from('profiles').select('data').eq('id', uid));
  const cur = p?.data?.[key] || [];
  await updateUserProfile(uid, { [key]: fn(cur) });
};
const union = (arr, v) => (arr.includes(v) ? arr : [...arr, v]);

// ───────────── EVENTS ─────────────
export const EVENT_STATUSES = ['draft', 'pending_approval', 'published', 'registration_closed', 'in_progress', 'completed', 'archived'];
export const STATUS_TRANSITIONS = {
  draft: ['pending_approval', 'published'], pending_approval: ['draft', 'published'],
  published: ['registration_closed', 'draft', 'archived'], registration_closed: ['in_progress', 'published'],
  in_progress: ['completed'], completed: ['archived'], archived: [],
};
export const normalizeStatus = (status) => {
  if (!status) return 'draft';
  const s = String(status).toLowerCase().replace(/\s+/g, '_');
  if (EVENT_STATUSES.includes(s)) return s;
  if (s === 'active' || s === 'open') return 'published';
  if (s === 'closed') return 'registration_closed';
  return 'published';
};
export const isPublicEvent = (e) => ['published', 'registration_closed', 'in_progress', 'completed'].includes(normalizeStatus(e.status)) && !e.flagged;

export const getAllEvents = async () => must(await supabase.from('events').select('*').order('created_at', { ascending: false })).map(mapEvent);
export const getEvent = async (eventId) => mapEvent(await one(supabase.from('events').select('*').eq('id', eventId)));
export const getOrganizerEvents = async (organizerId) => must(await supabase.from('events').select('*').eq('organizer_id', organizerId).order('created_at', { ascending: false })).map(mapEvent);
export const createEvent = async (organizerId, eventData) => {
  const { cols, data } = splitEvent({ ...eventData, organizerId });
  const status = normalizeStatus(eventData.status || 'published');
  const row = must(await supabase.from('events').insert({
    ...cols, status, organizer_id: organizerId,
    data: stripUndefined({ ...data, rounds: data.rounds || ['Registration', 'Screening', 'Assessment', 'Submission', 'Review', 'Shortlisting', 'Final', 'Results', 'Certification'] }),
  }).select('id').single());
  return row.id;
};
export const updateEvent = async (eventId, patch) => {
  const { cols, data } = splitEvent(patch);
  if (Object.keys(data).length) await patchData('events', { id: eventId }, data, cols);
  else if (Object.keys(cols).length) must(await supabase.from('events').update(cols).eq('id', eventId));
};
export const advanceEventRound = async (eventId) => {
  const e = await getEvent(eventId);
  await updateEvent(eventId, { currentRoundIndex: (e?.currentRoundIndex || 0) + 1 });
};

// ───────────── REGISTRATIONS ─────────────
export const registerForEvent = async (eventId, userId, formData = {}) => {
  const existing = await one(supabase.from('registrations').select('user_id').eq('event_id', eventId).eq('user_id', userId));
  if (existing) throw new Error('Already registered');
  must(await supabase.from('registrations').insert({ event_id: eventId, user_id: userId, status: 'Approved', data: { formData: stripUndefined(formData) } }));
  await patchArray(userId, 'registeredEvents', (a) => union(a, eventId));
};
export const getEventRegistrations = async (eventId) => must(await supabase.from('registrations').select('*').eq('event_id', eventId)).map(mapReg);
export const getUserRegistrations = async (userId) => {
  const rows = must(await supabase.from('registrations').select('event_id').eq('user_id', userId));
  const ids = rows.map((r) => r.event_id);
  if (!ids.length) return [];
  return must(await supabase.from('events').select('*').in('id', ids)).map(mapEvent);
};
export const getEventRegistration = async (eventId, userId) => mapReg(await one(supabase.from('registrations').select('*').eq('event_id', eventId).eq('user_id', userId)));
export const updateRegistrationStatus = async (eventId, userId, status) => {
  must(await supabase.from('registrations').update({ status }).eq('event_id', eventId).eq('user_id', userId));
};
export const checkInParticipant = async (eventId, userId) => { must(await supabase.rpc('check_in', { eid: eventId, uid: userId })); };

// ───────────── CERTIFICATES ─────────────
export const getUserCertificateForEvent = async (eventId, userId) => mapCert(await one(supabase.from('certificates').select('*').eq('event_id', eventId).eq('user_id', userId).limit(1)));
export const getUserCertificates = async (userId) => must(await supabase.from('certificates').select('*').eq('user_id', userId).order('issued_at', { ascending: false })).map(mapCert);
export const addCertificate = async (userId, certData) => {
  const id = `PIQO-${new Date().getFullYear()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  const { eventId, ...rest } = certData;
  must(await supabase.from('certificates').insert({ id, user_id: userId, event_id: eventId || null, data: stripUndefined({ ...rest, isManual: true }) }));
  return id;
};
export const issueCertificate = async (eventId, userId, eventTitle, participantName) => {
  const certId = `PIQO-${new Date().getFullYear()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  must(await supabase.from('certificates').insert({ id: certId, user_id: userId, event_id: eventId, data: { eventTitle, participantName, verified: true } }));
  const p = await one(supabase.from('profiles').select('data').eq('id', userId));
  await addNotification(userId, { type: 'certificate_issued', title: 'Certificate issued', message: `Your certificate for ${eventTitle} is ready.`, eventId });
  void p;
  return certId;
};
export const verifyCertificate = async (certId) => mapCert(await one(supabase.from('certificates').select('*').eq('id', certId)));

// ───────────── SUBMISSIONS ─────────────
export const getSubmission = async (eventId, userId) => mapSub(await one(supabase.from('submissions').select('*').eq('event_id', eventId).eq('user_id', userId)));
export const submitProject = async (eventId, userId, submissionData) => {
  const prev = await one(supabase.from('submissions').select('data').eq('event_id', eventId).eq('user_id', userId));
  const versions = [...(prev?.data?.versions || []), { ...stripUndefined(submissionData), timestamp: nowIso() }];
  must(await supabase.from('submissions').upsert({
    event_id: eventId, user_id: userId, status: 'Submitted', submitted_at: nowIso(),
    data: stripUndefined({ ...(prev?.data || {}), ...submissionData, versions }),
  }, { onConflict: 'event_id,user_id' }));
};
const uploadTo = async (bucket, path, file, onProgress) => {
  onProgress?.(10);
  const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type || undefined });
  if (error) throw new Error(error.message);
  onProgress?.(100);
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
};
const safeName = (n) => String(n).replace(/[^\w.\-]+/g, '_');
export const uploadSubmissionFile = (eventId, userId, file, onProgress) => uploadTo('submissions', `${eventId}/${userId}/${Date.now()}_${safeName(file.name)}`, file, onProgress);
export const uploadEventBanner = (file, onProgress) => uploadTo('banners', `${Date.now()}_${safeName(file.name)}`, file, onProgress);
export const uploadTeamFile = (teamId, file, onProgress) => uploadTo('team-files', `${teamId}/${Date.now()}_${safeName(file.name)}`, file, onProgress);
export const getEventSubmissions = async (eventId) => must(await supabase.from('submissions').select('*').eq('event_id', eventId)).map(mapSub);
export const evaluateSubmission = async (eventId, userId, evaluation) => {
  const { isShortlisted } = evaluation;
  must(await supabase.from('submissions').update({
    evaluation: stripUndefined(evaluation), status: isShortlisted ? 'Shortlisted' : 'Evaluated', evaluated_at: nowIso(),
  }).eq('event_id', eventId).eq('user_id', userId));
};

// ───────────── TEAMS ─────────────
export const getTeam = async (teamId) => mapTeam(await one(supabase.from('teams').select('*').eq('id', teamId)));
export const getEventTeams = async (eventId) => must(await supabase.from('teams').select('*').eq('event_id', eventId)).map(mapTeam);
export const createTeam = async (leaderId, teamName, eventId) => {
  const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();
  const row = must(await supabase.from('teams').insert({
    leader_id: leaderId, event_id: eventId || null, member_ids: [leaderId], invite_code: inviteCode,
    data: { name: teamName, tasks: [], links: [], vault: [] },
  }).select('id').single());
  await updateUserProfile(leaderId, { teamId: row.id });
  return { id: row.id, inviteCode };
};
export const joinTeam = async (userId, inviteCode) => {
  const { data, error } = await supabase.rpc('join_team', { code: inviteCode.trim() });
  if (error) throw new Error(error.message);
  void userId;
  return mapTeam(data);
};
export const subscribeToTeam = (teamId, callback) => live('team', 'teams', `id=eq.${teamId}`, async () => [await getTeam(teamId)]).start((rows) => callback(rows[0] || null));
export const disbandTeam = async (teamId) => {
  const t = await getTeam(teamId);
  if (!t) return;
  await Promise.all((t.memberIds || []).map((id) => updateUserProfile(id, { teamId: null }).catch(() => {})));
  must(await supabase.from('teams').delete().eq('id', teamId));
};
const patchTeam = (teamId, patch) => patchData('teams', { id: teamId }, patch, { updated_at: nowIso() });
export const updateTeamLinks = (teamId, links) => patchTeam(teamId, { links });
export const updateTeamVault = (teamId, vault) => patchTeam(teamId, { vault });
export const sendTeamMessage = async (teamId, userId, displayName, text) => {
  must(await supabase.from('team_messages').insert({ team_id: teamId, user_id: userId, display_name: displayName, text }));
};
export const subscribeToTeamMessages = (teamId, callback) => live('tmsg', 'team_messages', `team_id=eq.${teamId}`, async () =>
  must(await supabase.from('team_messages').select('*').eq('team_id', teamId).order('created_at', { ascending: true }).limit(100)).map(mapMsg)).start(callback);
export const addTeamVaultFile = async (teamId, fileData) => { const t = await getTeam(teamId); await patchTeam(teamId, { vault: [...(t?.vault || []), fileData] }); };
export const leaveTeam = async (userId, teamId) => {
  const t = await getTeam(teamId);
  must(await supabase.from('teams').update({ member_ids: (t?.memberIds || []).filter((m) => m !== userId), updated_at: nowIso() }).eq('id', teamId));
  await updateUserProfile(userId, { teamId: null });
};
export const addTeamTask = async (teamId, taskData) => { const t = await getTeam(teamId); await patchTeam(teamId, { tasks: [...(t?.tasks || []), { id: `task_${Date.now()}`, ...taskData, createdAt: nowIso() }] }); };
export const updateTeamTaskStatus = (teamId, tasks) => patchTeam(teamId, { tasks });
export const addTeamLink = async (teamId, linkData) => { const t = await getTeam(teamId); await patchTeam(teamId, { links: [...(t?.links || []), { id: `link_${Date.now()}`, ...linkData, createdAt: nowIso() }] }); };

// ───────────── NOTIFICATIONS ─────────────
export const addNotification = async (userId, n) => {
  const { type, title, message, eventId } = n;
  must(await supabase.from('notifications').insert({ user_id: userId, type, title, message, event_id: eventId || null, read: false }));
};
export const subscribeToNotifications = (userId, callback) => live('notif', 'notifications', `user_id=eq.${userId}`, async () =>
  must(await supabase.from('notifications').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(50)).map(mapNotif)).start(callback);
export const markNotificationRead = async (userId, id) => { must(await supabase.from('notifications').update({ read: true }).eq('id', id).eq('user_id', userId)); };
export const deleteNotification = async (userId, id) => { must(await supabase.from('notifications').delete().eq('id', id).eq('user_id', userId)); };

// ───────────── ANNOUNCEMENTS / EMERGENCIES ─────────────
export const postAnnouncement = async (eventId, organizerId, message, pinned = false) => {
  must(await supabase.from('announcements').insert({ event_id: eventId, organizer_id: organizerId, message, pinned }));
};
export const getAnnouncements = async (eventId) => must(await supabase.from('announcements').select('*').eq('event_id', eventId).order('created_at', { ascending: false }))
  .map((r) => ({ id: r.id, eventId: r.event_id, organizerId: r.organizer_id, message: r.message, pinned: r.pinned, createdAt: ts(r.created_at) }));
export const addEmergencyAlert = async (eventId, message) => { must(await supabase.from('emergencies').insert({ event_id: eventId, message })); };
export const subscribeToEmergencies = (eventId, callback) => live('emerg', 'emergencies', `event_id=eq.${eventId}`, async () =>
  must(await supabase.from('emergencies').select('*').eq('event_id', eventId).order('created_at', { ascending: false }).limit(5))
    .map((r) => ({ id: r.id, message: r.message, createdAt: ts(r.created_at) }))).start(callback);

// ───────────── COMMUNITIES ─────────────
export const getCommunities = async () => must(await supabase.from('communities').select('*')).map(mapComm);
export const createCommunity = async (commData) => {
  const { memberIds, ...rest } = commData;
  const row = must(await supabase.from('communities').insert({ member_ids: memberIds || [], members_count: memberIds?.length || 1, data: stripUndefined(rest) }).select('id').single());
  if (memberIds?.length) await patchArray(memberIds[0], 'joinedCommunities', (a) => union(a, row.id));
  return row.id;
};
export const joinCommunity = async (userId, communityId) => {
  const c = must(await supabase.from('communities').select('member_ids').eq('id', communityId).single());
  const ids = union(c.member_ids || [], userId);
  must(await supabase.from('communities').update({ member_ids: ids, members_count: ids.length }).eq('id', communityId));
  await patchArray(userId, 'joinedCommunities', (a) => union(a, communityId));
};
export const leaveCommunity = async (userId, communityId) => {
  const c = must(await supabase.from('communities').select('member_ids').eq('id', communityId).single());
  const ids = (c.member_ids || []).filter((m) => m !== userId);
  must(await supabase.from('communities').update({ member_ids: ids, members_count: ids.length }).eq('id', communityId));
  await patchArray(userId, 'joinedCommunities', (a) => a.filter((x) => x !== communityId));
};
export const sendCommunityMessage = async (communityId, userId, displayName, text) => {
  must(await supabase.from('community_messages').insert({ community_id: communityId, user_id: userId, display_name: displayName, text }));
};
export const subscribeToCommunityMessages = (communityId, callback) => live('cmsg', 'community_messages', `community_id=eq.${communityId}`, async () =>
  must(await supabase.from('community_messages').select('*').eq('community_id', communityId).order('created_at', { ascending: true }).limit(100)).map(mapMsg)).start(callback);

// ───────────── SUPPORT, ASSESSMENTS ─────────────
export const createSupportTicket = async (ticketData) => {
  const uid = await currentUid();
  const row = must(await supabase.from('tickets').insert({ user_id: uid || null, data: stripUndefined(ticketData) }).select('id').single());
  return row.id;
};
export const submitAssessment = async (eventId, userId, assessmentData) => {
  must(await supabase.from('assessments').upsert({ event_id: eventId, user_id: userId, data: stripUndefined(assessmentData), submitted_at: nowIso() }, { onConflict: 'event_id,user_id' }));
};
export const getAssessment = async (eventId, userId) => {
  const r = await one(supabase.from('assessments').select('*').eq('event_id', eventId).eq('user_id', userId));
  return r ? { ...r.data, id: r.user_id, userId: r.user_id, eventId: r.event_id, submittedAt: ts(r.submitted_at) } : null;
};

// ───────────── ACHIEVEMENTS ─────────────
export const getUserAchievements = async (userId) => must(await supabase.from('achievements').select('*').eq('user_id', userId).order('created_at', { ascending: false })).map(mapAch);
export const addAchievement = async (userId, data) => must(await supabase.from('achievements').insert({ user_id: userId, data: stripUndefined(data) }).select('id').single()).id;
export const updateAchievement = async (id, data) => { await patchData('achievements', { id }, data, { updated_at: nowIso() }); };
export const deleteAchievement = async (id) => { must(await supabase.from('achievements').delete().eq('id', id)); };

// ───────────── SAVED EVENTS ─────────────
export const toggleSaveEvent = async (userId, eventId) => {
  await patchArray(userId, 'savedEvents', (a) => (a.includes(eventId) ? a.filter((x) => x !== eventId) : [...a, eventId]));
};
export const getUserSavedEvents = async (userId) => {
  const p = await getUserProfile(userId);
  return getEventsByIds(p?.savedEvents || []);
};

// ───────────── ROUNDS, LIFECYCLE, VIEWS ─────────────
export const transitionEventStatus = async (eventId, from, to, actorId) => {
  const current = normalizeStatus(from);
  if (!(STATUS_TRANSITIONS[current] || []).includes(to)) throw new Error(`Cannot move an event from ${current} to ${to}`);
  await updateEvent(eventId, { status: to });
  if (actorId) await logAudit({ actorId, action: 'event.status_change', targetType: 'event', targetId: eventId, meta: { from: current, to } });
};
export const getEventRounds = async (eventId) => must(await supabase.from('rounds').select('*').eq('event_id', eventId).order('ord', { ascending: true })).map(mapRound);
export const saveEventRound = async (eventId, round) => {
  const { id, order, eventId: _e, ...data } = round;
  const row = { event_id: eventId, ord: order ?? 0, data: stripUndefined(data) };
  if (id && !String(id).startsWith('legacy-')) { must(await supabase.from('rounds').update(row).eq('id', id)); return id; }
  return must(await supabase.from('rounds').insert(row).select('id').single()).id;
};
export const deleteEventRound = async (eventId, roundId) => { must(await supabase.from('rounds').delete().eq('id', roundId).eq('event_id', eventId)); };
export const reorderEventRounds = async (eventId, ids) => { await Promise.all(ids.map((rid, i) => supabase.from('rounds').update({ ord: i }).eq('id', rid).eq('event_id', eventId))); };
export const getRoundsWithFallback = async (event) => {
  const sub = await getEventRounds(event.id);
  if (sub.length) return sub;
  return (event.rounds || []).map((name, i) => ({ id: `legacy-${i}`, name, type: 'stage', order: i, legacy: true }));
};
export const incrementViewOnce = async (eventId) => {
  const key = `piqo_viewed_${eventId}`;
  if (sessionStorage.getItem(key)) return;
  sessionStorage.setItem(key, '1');
  await supabase.rpc('increment_view', { eid: eventId });
};
export const trackRecentlyViewed = async (uid, eventId, cap = 12) => {
  await patchArray(uid, 'recentlyViewed', (a) => [eventId, ...a.filter((x) => x !== eventId)].slice(0, cap));
};
export const getEventsByIds = async (ids = []) => {
  if (!ids.length) return [];
  const rows = must(await supabase.from('events').select('*').in('id', ids)).map(mapEvent);
  return ids.map((i) => rows.find((r) => r.id === i)).filter(Boolean);
};
export const getMyRounds = async (userId) => {
  const regs = await getUserRegistrations(userId);
  const out = [];
  await Promise.all(regs.map(async (ev) => {
    (await getEventRounds(ev.id)).forEach((rd) => { const end = rd.endDate || rd.cutoff; if (end) out.push({ ...rd, eventId: ev.id, eventTitle: ev.title, deadline: end }); });
  }));
  return out.filter((r) => new Date(r.deadline) >= new Date()).sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
};
export const duplicateEvent = async (eventId, organizerId) => {
  const src = await getEvent(eventId);
  if (!src) throw new Error('Event not found');
  const { id, createdAt, updatedAt, registeredCount, viewCount, startDate, endDate, deadline, date, registrationDeadline, ...rest } = src;
  const newId = await createEvent(organizerId, { ...rest, title: `${src.title} (Copy)`, status: 'draft', currentRoundIndex: 0 });
  const rounds = await getEventRounds(eventId);
  await Promise.all(rounds.map(({ id: _i, startDate: _s, endDate: _e, cutoff: _c, ...rd }) => saveEventRound(newId, rd)));
  return newId;
};
export const inviteCoOrganizer = async (eventId, email, invitedBy) => { must(await supabase.from('co_organizers').insert({ event_id: eventId, email: email.trim().toLowerCase(), invited_by: invitedBy })); };
export const getCoOrganizers = async (eventId) => must(await supabase.from('co_organizers').select('*').eq('event_id', eventId)).map((r) => ({ id: r.id, email: r.email, status: r.status, role: 'co-organizer' }));
export const removeCoOrganizer = async (eventId, id) => { must(await supabase.from('co_organizers').delete().eq('id', id)); };
export const computeFunnel = (registrations = [], submissions = []) => {
  const approved = registrations.filter((r) => String(r.status).toLowerCase() === 'approved');
  const submitted = new Set(submissions.map((s) => s.userId));
  const shortlisted = submissions.filter((s) => s.status === 'Shortlisted');
  const completed = registrations.filter((r) => r.checkedIn || r.completed);
  return [
    { stage: 'Registered', value: registrations.length }, { stage: 'Approved', value: approved.length },
    { stage: 'Submitted', value: submitted.size }, { stage: 'Shortlisted', value: shortlisted.length }, { stage: 'Completed', value: completed.length },
  ];
};

// ───────────── ADMIN ─────────────
export const logAudit = async ({ actorId, action, targetType, targetId, meta = {} }) => {
  must(await supabase.from('audit_logs').insert({ actor_id: actorId, action, target_type: targetType, target_id: targetId, meta }));
};
export const getAuditLogs = async (max = 200) => must(await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(max)).map(mapAudit);
export const createOrganizerRequest = async ({ userId, name, collegeId, type = 'organizer', ...rest }) => {
  must(await supabase.from('organizer_requests').insert({ user_id: userId, name, college_id: collegeId || null, type, data: stripUndefined(rest) }));
};
export const getOrganizerRequests = async (collegeId) => {
  let q = supabase.from('organizer_requests').select('*').order('created_at', { ascending: false });
  if (collegeId) q = q.eq('college_id', collegeId);
  return must(await q).map(mapReq);
};
export const resolveOrganizerRequest = async (reqId, status, actorId, userId, collegeId, type = 'organizer') => {
  must(await supabase.from('organizer_requests').update({ status, resolved_by: actorId, resolved_at: nowIso() }).eq('id', reqId));
  if (status === 'approved' && userId) {
    must(await supabase.from('profiles').update({ role: type === 'college_admin' ? 'college_admin' : 'organizer', ...(collegeId ? { college_id: collegeId } : {}) }).eq('id', userId));
  }
  await logAudit({ actorId, action: `organizer_request.${status}`, targetType: 'organizerRequest', targetId: reqId });
};
export const getCollegeOrganizers = async (collegeId) => must(await supabase.from('profiles').select('*').eq('role', 'organizer').eq('college_id', collegeId)).map(mapProfile);
export const revokeOrganizer = async (userId, actorId, collegeId) => {
  must(await supabase.from('profiles').update({ role: 'participant', ...(collegeId ? { college_id: collegeId } : {}) }).eq('id', userId));
  await logAudit({ actorId, action: 'organizer.revoked', targetType: 'user', targetId: userId });
};
export const getCollegeEvents = async (collegeId) => must(await supabase.from('events').select('*').eq('college_id', collegeId)).map(mapEvent);
export const getColleges = async () => must(await supabase.from('colleges').select('*').order('name')).map(mapCollege);
export const createCollege = async ({ name, adminEmail }, actorId) => {
  const row = must(await supabase.from('colleges').insert({ name, admin_email: adminEmail || null }).select('id').single());
  await logAudit({ actorId, action: 'college.created', targetType: 'college', targetId: row.id });
  return row.id;
};
export const setCollegeSuspended = async (collegeId, suspended, actorId) => {
  must(await supabase.from('colleges').update({ suspended }).eq('id', collegeId));
  await logAudit({ actorId, action: suspended ? 'college.suspended' : 'college.unsuspended', targetType: 'college', targetId: collegeId });
};
export const getFlaggedEvents = async () => must(await supabase.from('events').select('*').eq('flagged', true)).map(mapEvent);
export const flagEvent = async (eventId, reason) => { must(await supabase.rpc('flag_event', { eid: eventId, reason })); };
export const moderateEvent = async (eventId, action, actorId) => {
  if (action === 'dismiss') { must(await supabase.from('events').update({ flagged: false }).eq('id', eventId)); }
  else { must(await supabase.from('events').update({ flagged: false, status: 'draft' }).eq('id', eventId)); }
  await logAudit({ actorId, action: `event.flag_${action}`, targetType: 'event', targetId: eventId });
};
export const getAllRegistrationsCount = async () => (await supabase.from('registrations').select('*', { count: 'exact', head: true })).count || 0;

// ───────────── SERVER-FREE NOTIFICATIONS ─────────────
export const notifyEventParticipants = async (eventId, notification) => {
  const regs = await getEventRegistrations(eventId);
  const rows = regs.filter((r) => String(r.status).toLowerCase() === 'approved').map((r) => ({ user_id: r.userId, type: notification.type, title: notification.title, message: notification.message, event_id: eventId, read: false }));
  if (rows.length) must(await supabase.from('notifications').insert(rows));
};
export const publishResults = async (eventId, title) => {
  await updateEvent(eventId, { resultsPublished: true });
  await notifyEventParticipants(eventId, { type: 'results_published', title: 'Results are out', message: `Results for ${title} have been published.` });
};
/** Run when a student opens the app: creates "round opened" / "deadline in 24h" notices once each. */
export const syncRoundReminders = async (userId) => {
  const events = await getUserRegistrations(userId);
  const now = Date.now();
  const rows = [];
  await Promise.all(events.map(async (ev) => {
    for (const rd of await getEventRounds(ev.id)) {
      const start = rd.startDate && new Date(rd.startDate).getTime();
      const end = rd.endDate && new Date(rd.endDate).getTime();
      if (start && start <= now && (!end || end > now)) rows.push({ id: `open-${ev.id}-${rd.id}`, user_id: userId, type: 'round_opened', title: 'Round opened', message: `${rd.name} is now open for ${ev.title}.`, event_id: ev.id });
      if (end && end > now && end - now <= 864e5) rows.push({ id: `due24-${ev.id}-${rd.id}`, user_id: userId, type: 'deadline_24h', title: 'Deadline in 24 hours', message: `${rd.name} for ${ev.title} closes within 24 hours.`, event_id: ev.id });
    }
  }));
  if (rows.length) await supabase.from('notifications').upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
};
