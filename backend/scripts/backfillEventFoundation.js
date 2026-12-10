const { applicationDefault, initializeApp, deleteApp } = require('firebase-admin/app');
const { FieldPath, getFirestore } = require('firebase-admin/firestore');
const { labels, lifecycleOf } = require('../lib/eventLifecycle');
const { resolveRoundName, resolveRoundType } = require('../lib/eventAccess');

function eventDefaults(event) {
  const count = Math.max(0, event.viewCount ?? 0, event.viewsCount ?? 0);
  return {
    lifecycleStatus: lifecycleOf(event),
    aboutText: event.description ?? '',
    themeAndTracks: { intro: event.themeIntro ?? '', tracks: event.tracks ?? [] },
    details: event.rules ?? '',
    gallery: [],
    contacts: [],
    rewards: [],
    aboutHost: '',
    viewCount: count,
    viewsCount: count,
  };
}

function roundDefaults(round, index) {
  return {
    name: resolveRoundName(round).trim() || `Round ${index + 1}`,
    type: resolveRoundType(round),
    startDate: round?.startDate ?? round?.date ?? '',
    endDate: round?.endDate ?? round?.deadline ?? '',
    instructions: round?.instructions ?? round?.description ?? '',
    cutoffCount: round?.cutoffCount ?? null,
    order: index,
  };
}

function missingFields(existing, defaults) {
  return Object.fromEntries(Object.entries(defaults).filter(([key]) => existing[key] == null && defaults[key] != null));
}

async function backfillEvent(db, eventRef, apply) {
  return db.runTransaction(async transaction => {
    const [snapshot, storedRounds] = await Promise.all([
      transaction.get(eventRef),
      transaction.get(eventRef.collection('rounds')),
    ]);
    if (!snapshot.exists) return 'skipped';
    const event = snapshot.data();
    if (!Object.hasOwn(labels, event.lifecycleStatus)
      && !Object.values(labels).includes(event.status)
      && event.status !== 'Active') return 'needsReview';
    if (event.lifecycleStatus != null && !Object.hasOwn(labels, event.lifecycleStatus)) return 'needsReview';

    if ([event.viewCount, event.viewsCount].some(count => count != null && (!Number.isSafeInteger(count) || count < 0))) {
      return 'needsReview';
    }
    const contentFields = ['aboutText', 'details', 'aboutHost'];
    const listFields = ['gallery', 'contacts', 'rewards'];
    if (contentFields.some(key => event[key] != null && typeof event[key] !== 'string')
      || listFields.some(key => event[key] != null && !Array.isArray(event[key]))) return 'needsReview';
    const eventPatch = missingFields(event, eventDefaults(event));
    const theme = event.themeAndTracks;
    if (theme != null) {
      if (typeof theme !== 'object' || Array.isArray(theme)
        || (theme.intro != null && typeof theme.intro !== 'string')
        || (theme.tracks != null && !Array.isArray(theme.tracks))) return 'needsReview';
      const themePatch = missingFields(theme, {
        intro: event.themeIntro ?? '',
        tracks: event.tracks ?? [],
      });
      if (Object.keys(themePatch).length) eventPatch.themeAndTracks = { ...theme, ...themePatch };
    }

    if (eventPatch.aboutText != null && typeof eventPatch.aboutText !== 'string'
      || eventPatch.details != null && typeof eventPatch.details !== 'string'
      || eventPatch.themeAndTracks && (typeof eventPatch.themeAndTracks.intro !== 'string'
        || !Array.isArray(eventPatch.themeAndTracks.tracks))) return 'needsReview';
    const rounds = event.rounds ?? [];
    if (!Array.isArray(rounds)) return 'needsReview';
    if (storedRounds.empty && !rounds.length) return 'needsReview';

    const roundWrites = [];
    if (storedRounds.empty) {
      const ids = new Set();
      for (const [index, round] of rounds.entries()) {
        if (!round || !['string', 'object'].includes(typeof round) || Array.isArray(round)) return 'needsReview';
        const id = round?.id ?? `round-${index + 1}`;
        if (typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id) || ids.has(id)) return 'needsReview';
        ids.add(id);
        const existing = typeof round === 'object' ? round : {};
        const data = { ...existing, ...roundDefaults(round, index), id, order: existing.order ?? index };
        roundWrites.push([eventRef.collection('rounds').doc(id), data]);
      }
      eventPatch.rounds = roundWrites.map(([, round]) => round);
    } else {
      const normalized = storedRounds.docs.map((doc, index) => {
        const round = doc.data();
        const embeddedIndex = rounds.findIndex((entry, position) => (entry?.id ?? `round-${position + 1}`) === doc.id);
        const patch = missingFields(round, { ...roundDefaults(round, embeddedIndex === -1 ? index : embeddedIndex), id: doc.id });
        if (!Object.hasOwn(round, 'cutoffCount')) patch.cutoffCount = null;
        if (Object.keys(patch).length) roundWrites.push([doc.ref, patch]);
        return { ...round, ...patch };
      });
      if (event.rounds == null) eventPatch.rounds = normalized.sort((a, b) => a.order - b.order);
    }

    if (!Object.keys(eventPatch).length && !roundWrites.length) return 'ready';
    if (!apply) return 'pending';
    if (roundWrites.length + Number(Object.keys(eventPatch).length > 0) > 500) return 'needsReview';
    if (Object.keys(eventPatch).length) transaction.update(eventRef, eventPatch);
    for (const [ref, patch] of roundWrites) transaction.set(ref, patch, { merge: true });
    return 'updated';
  });
}

async function backfillEvents(db, { apply = false, eventId } = {}) {
  const counts = { ready: 0, pending: 0, updated: 0, needsReview: 0, skipped: 0 };
  const reviewIds = [];
  const processEvent = async ref => {
    const outcome = await backfillEvent(db, ref, apply);
    counts[outcome]++;
    if (outcome === 'needsReview') reviewIds.push(ref.id);
  };
  if (eventId) {
    await processEvent(db.collection('events').doc(eventId));
  } else {
    const query = db.collection('events').orderBy(FieldPath.documentId()).limit(100);
    let page = await query.get();
    while (!page.empty) {
      for (const doc of page.docs) await processEvent(doc.ref);
      page = await query.startAfter(page.docs.at(-1)).get();
    }
  }
  return { ...counts, reviewIds };
}

async function main() {
  const [projectId, mode = '--check', eventId, ...extra] = process.argv.slice(2);
  if (!projectId || !/^[a-z][a-z0-9-]{3,62}$/.test(projectId)
      || !['--check', '--apply'].includes(mode) || (eventId && !/^[\w-]{1,128}$/.test(eventId)) || extra.length) {
    throw new Error('Usage: node scripts/backfillEventFoundation.js PROJECT_ID [--check|--apply] [EVENT_ID]');
  }
  const firebaseOptions = { projectId };
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    const credential = applicationDefault();
    await credential.getAccessToken();
    firebaseOptions.credential = credential;
  }
  const app = initializeApp(firebaseOptions);
  try {
    const result = await backfillEvents(getFirestore(app), { apply: mode === '--apply', eventId });
    console.log(JSON.stringify({ projectId, mode, ...result }, null, 2));
    if (result.pending || result.needsReview || result.skipped || result.ready + result.updated === 0) {
      process.exitCode = 1;
    }
  } finally {
    await deleteApp(app);
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { backfillEvents };
