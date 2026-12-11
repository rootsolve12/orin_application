const DEMO_ROLE_KEY = 'orin_demo_role';
const DEMO_STATE_KEY = 'orin_demo_state_v1';

const DEMO_USERS = {
  participant: {
    uid: 'demo-student-1',
    email: 'aarav.student@iitmadras.ac.in',
    displayName: 'Aarav Sharma',
    emailVerified: true,
    role: 'participant',
    verifiedInstitution: 'IIT Madras',
  },
  organizer: {
    uid: 'demo-organizer-1',
    email: 'maya.organizer@iitmadras.ac.in',
    displayName: 'Maya Krishnan',
    emailVerified: true,
    role: 'organizer',
    verifiedInstitution: 'IIT Madras',
  },
  evaluator: {
    uid: 'demo-evaluator-1',
    email: 'karthik.judge@iitmadras.ac.in',
    displayName: 'Prof. Karthik Nair',
    emailVerified: true,
    role: 'evaluator',
    verifiedInstitution: 'IIT Madras',
  },
  institution: {
    uid: 'demo-college-admin-1',
    email: 'dean.campus@iitmadras.ac.in',
    displayName: 'Dr. Ramesh Iyer',
    emailVerified: true,
    role: 'institution',
    verifiedInstitution: 'IIT Madras',
    collegeId: 'iit-madras',
  },
  admin: {
    uid: 'demo-super-admin-1',
    email: 'root@orin.edu',
    displayName: 'ORIN Super Admin',
    emailVerified: true,
    role: 'admin',
    verifiedInstitution: null,
  },
};

function futureIso(days) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

function createInitialState() {
  return {
    users: {
      'demo-student-1': {
        id: 'demo-student-1',
        uid: 'demo-student-1',
        displayName: 'Aarav Sharma',
        username: 'aarav-sharma',
        email: 'aarav.student@iitmadras.ac.in',
        institution: 'IIT Madras',
        department: 'Computer Science',
        degreeProgram: 'B.Tech',
        academicYear: '3',
        skills: ['React', 'Python', 'AI/ML', 'Node.js'],
        interests: ['Hackathons', 'AI', 'Web'],
        techStack: ['React', 'Python', 'Node.js'],
        bio: 'Building student tools and AI prototypes.',
        onboardingComplete: true,
        publicPortfolio: true,
        savedEvents: ['evt-design-assembly'],
        registeredEvents: ['evt-futurecraft'],
        recentlyViewed: [{ eventId: 'evt-futurecraft', viewedAt: new Date().toISOString() }],
        teamId: 'team-pixel-labs',
      },
      'demo-organizer-1': {
        id: 'demo-organizer-1',
        uid: 'demo-organizer-1',
        displayName: 'Maya Krishnan',
        username: 'maya-k',
        email: 'maya.organizer@iitmadras.ac.in',
        institution: 'IIT Madras',
        department: 'Electrical Engineering',
        onboardingComplete: true,
        skills: ['Event Ops', 'Robotics'],
        savedEvents: [],
        registeredEvents: [],
      },
      'demo-student-2': {
        id: 'demo-student-2',
        uid: 'demo-student-2',
        displayName: 'Diya Nair',
        username: 'diya-nair',
        email: 'diya@iitmadras.ac.in',
        institution: 'IIT Madras',
        department: 'Data Science',
        organizerInterest: true,
      },
    },
    events: [
      {
        id: 'evt-futurecraft',
        title: 'Futurecraft AI Hackathon 2027',
        category: 'Hackathons',
        difficulty: 'Intermediate',
        tags: 'AI, Web, Campus Innovation',
        mode: 'Hybrid',
        location: 'Chennai, IITM Research Park',
        hallDetails: 'ICSR Auditorium',
        date: futureIso(14),
        endDate: futureIso(16),
        registrationDeadline: futureIso(7),
        maxCapacity: 150,
        registeredCount: 42,
        viewsCount: 318,
        waitlistEnabled: true,
        isTeamEvent: true,
        minTeamSize: 2,
        maxTeamSize: 4,
        eligibility: 'Open to All',
        registrationFeeType: 'Free',
        status: 'In Progress',
        currentRoundIndex: 1,
        organizerId: 'demo-organizer-1',
        organizerName: 'Maya Krishnan',
        hostingCollege: 'IIT Madras',
        institutionScope: 'IIT Madras',
        hostDepartment: 'Centre for Innovation',
        aboutHost: 'Hosted by the **Centre for Innovation** at IIT Madras to connect student builders with real campus challenges.',
        description: 'Welcome to **Futurecraft AI Hackathon 2027** — a 48-hour build sprint focused on practical AI, campus automation, and civic tech.\n\n### What makes it different\n- Real problem statements curated with faculty and industry mentors\n- Transparent **6-factor rubric** scoring\n- Verified QR-enabled credentials on completion',
        themeIntro: 'Choose one of the core **2027 Problem Tracks** below for your team submission.',
        tracks: [
          { name: 'Campus Copilot', description: 'AI tools that streamline academic workflows, scheduling, and accessibility.' },
          { name: 'Climate & Mobility', description: 'Smart transit, energy optimization, and sustainable campus operations.' },
        ],
        details: '## Rules & Guidelines\n- Original code written during the sprint window.\n- Teams of **2–4 members** must lock final deliverables before the round deadline.\n- Include a working demo link or repository.',
        contacts: [
          { name: 'Maya Krishnan', role: 'Lead Organizer', email: 'maya.organizer@iitmadras.ac.in', phone: '+91 98400 11223' },
        ],
        rewards: [
          { position: '1st Place', prize: '₹75,000 + Incubation Fast-Track', description: 'Awarded to top overall score' },
          { position: '2nd Place', prize: '₹40,000', description: 'Runner-up team prize' },
        ],
        faqs: [
          { q: 'Can cross-college teams apply?', a: 'Yes, teams with members from any accredited university are eligible.' },
        ],
        rounds: [
          { id: 'r1', name: 'Registration & Team Formation', type: 'Registration', startDate: futureIso(-3), endDate: futureIso(7), instructions: 'Register solo or with your team and confirm eligibility.', cutoffCount: 150, order: 0 },
          { id: 'r2', name: 'Prototype Submission', type: 'Submission', startDate: futureIso(1), endDate: futureIso(12), instructions: 'Upload your **GitHub repo**, pitch deck PDF, and demo video link before locking.', cutoffCount: 30, order: 1 },
          { id: 'r3', name: 'Live Jury Pitch', type: 'Interview', startDate: futureIso(15), endDate: futureIso(15), instructions: '10-minute live demo + Q&A with panel judges.', meetingUrl: 'https://meet.example.com/futurecraft', cutoffCount: 10, order: 2 },
          { id: 'r4', name: 'Results & Credentials', type: 'Results', startDate: futureIso(16), endDate: futureIso(16), instructions: 'Ranked standings and verified ORIN certificates released.', order: 3 },
        ],
        coOrganizerIds: [],
        coOrganizerProfiles: [],
      },
      {
        id: 'evt-design-assembly',
        title: 'Product & UX Design Assembly',
        category: 'Workshops',
        difficulty: 'Beginner',
        tags: 'Figma, UI/UX, Design Systems',
        mode: 'Online',
        date: futureIso(9),
        endDate: futureIso(10),
        registrationDeadline: futureIso(5),
        maxCapacity: 250,
        registeredCount: 84,
        viewsCount: 210,
        waitlistEnabled: true,
        isTeamEvent: false,
        eligibility: 'Open to All',
        registrationFeeType: 'Free',
        status: 'Published',
        currentRoundIndex: 0,
        organizerId: 'demo-organizer-1',
        organizerName: 'Maya Krishnan',
        hostingCollege: 'IIT Madras',
        institutionScope: 'IIT Madras',
        description: 'Hands-on workshop on **accessible design systems**, prototyping flows, and rapid usability testing.',
        rounds: [
          { id: 'da-1', name: 'Registration', type: 'Registration', startDate: futureIso(0), endDate: futureIso(5), instructions: 'Reserve your seat for the live online session.', order: 0 },
          { id: 'da-2', name: 'Design Critique Quiz', type: 'Quiz', startDate: futureIso(9), endDate: futureIso(10), instructions: 'Complete the short assessment at the end of the workshop to earn your certificate.', quizUrl: 'https://orin.example/quiz/design-assembly', order: 1 },
        ],
      },
      {
        id: 'evt-systems-challenge',
        title: 'National Distributed Systems Challenge',
        category: 'Coding Competitions',
        difficulty: 'Advanced',
        tags: 'Rust, Go, Distributed Systems',
        mode: 'Online',
        date: futureIso(21),
        endDate: futureIso(23),
        registrationDeadline: futureIso(18),
        maxCapacity: 100,
        registeredCount: 61,
        viewsCount: 412,
        isTeamEvent: true,
        minTeamSize: 1,
        maxTeamSize: 3,
        eligibility: 'University Students Only',
        registrationFeeType: 'Free',
        status: 'Published',
        currentRoundIndex: 0,
        organizerId: 'demo-organizer-other',
        organizerName: 'Ananya Rao',
        hostingCollege: 'NIT Trichy',
        institutionScope: 'NIT Trichy',
        description: 'Build a **fault-tolerant key-value store** with automated chaos grading and latency benchmarks.',
        rewards: [{ position: 'Winner', prize: '₹1,00,000 + Internship Interviews', description: 'Top team overall' }],
        rounds: [
          { id: 'sys-1', name: 'Qualifier Quiz', type: 'Quiz', startDate: futureIso(19), endDate: futureIso(20), instructions: 'Timed systems fundamentals screening.', order: 0 },
          { id: 'sys-2', name: 'Final Benchmark Submission', type: 'Submission', startDate: futureIso(21), endDate: futureIso(23), instructions: 'Submit repository and benchmark report.', order: 1 },
        ],
      },
      {
        id: 'evt-draft-sprint',
        title: 'Spring Robotics Sprint (Draft)',
        category: 'Innovation Challenges',
        difficulty: 'Intermediate',
        tags: 'Robotics, Embedded, IoT',
        mode: 'Offline',
        location: 'Chennai',
        date: futureIso(30),
        endDate: futureIso(31),
        registrationDeadline: futureIso(25),
        maxCapacity: 80,
        registeredCount: 0,
        viewsCount: 12,
        isTeamEvent: true,
        minTeamSize: 2,
        maxTeamSize: 4,
        status: 'Draft',
        currentRoundIndex: 0,
        organizerId: 'demo-organizer-1',
        organizerName: 'Maya Krishnan',
        hostingCollege: 'IIT Madras',
        institutionScope: 'IIT Madras',
        description: 'Draft hardware sprint ready for readiness check and publication.',
        rounds: [
          { id: 'rob-1', name: 'Registration', type: 'Registration', startDate: futureIso(5), endDate: futureIso(25), instructions: 'Submit team hardware roster.', order: 0 },
        ],
      },
    ],
    registrations: {
      'evt-futurecraft': [
        {
          id: 'demo-student-1',
          userId: 'demo-student-1',
          eventId: 'evt-futurecraft',
          status: 'Approved',
          checkedIn: true,
          registeredAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
          organizerNote: 'Strong AI portfolio — cleared for Prototype Submission.',
          formData: { registrationData: { firstName: 'Aarav', lastName: 'Sharma', email: 'aarav.student@iitmadras.ac.in', institute: 'IIT Madras', domain: 'Engineering', course: 'B.Tech CS', gradYear: '2027' } },
          autoFilledProfile: { name: 'Aarav Sharma', email: 'aarav.student@iitmadras.ac.in', institution: 'IIT Madras', degreeProgram: 'B.Tech CS', academicYear: '2027' },
        },
        {
          id: 'demo-pending-1',
          userId: 'demo-pending-1',
          eventId: 'evt-futurecraft',
          status: 'Pending',
          checkedIn: false,
          registeredAt: new Date(Date.now() - 86_400_000).toISOString(),
          formData: { registrationData: { firstName: 'Karthik', lastName: 'Subramanian', email: 'karthik@ssn.edu.in', institute: 'SSN College of Engineering', domain: 'Engineering', course: 'B.E. ECE', gradYear: '2026' } },
          autoFilledProfile: { name: 'Karthik Subramanian', email: 'karthik@ssn.edu.in', institution: 'SSN College of Engineering', degreeProgram: 'B.E. ECE', academicYear: '2026' },
        },
        {
          id: 'demo-pending-2',
          userId: 'demo-pending-2',
          eventId: 'evt-futurecraft',
          status: 'Pending',
          checkedIn: false,
          registeredAt: new Date().toISOString(),
          formData: { registrationData: { firstName: 'Sneha', lastName: 'Menon', email: 'sneha@vit.ac.in', institute: 'VIT Chennai', domain: 'Management', course: 'MBA Tech', gradYear: '2026' } },
          autoFilledProfile: { name: 'Sneha Menon', email: 'sneha@vit.ac.in', institution: 'VIT Chennai', degreeProgram: 'MBA Tech', academicYear: '2026' },
        },
      ],
    },
    submissions: {
      'evt-futurecraft': [
        {
          id: 'demo-student-1',
          userId: 'demo-student-1',
          eventId: 'evt-futurecraft',
          status: 'Submitted',
          isFinalLock: true,
          links: [{ type: 'GitHub', url: 'https://github.com/orin-demo/campus-copilot' }],
          files: [{ name: 'architecture-pitch.pdf', path: 'submissions/evt-futurecraft/demo-student-1/architecture-pitch.pdf', size: '1.4 MB' }],
          versions: [{ timestamp: new Date().toISOString(), isFinalLock: true }],
          autoFilledProfile: { name: 'Aarav Sharma', email: 'aarav.student@iitmadras.ac.in' },
        },
        {
          id: 'demo-student-2',
          userId: 'demo-student-2',
          eventId: 'evt-futurecraft',
          status: 'Submitted',
          isFinalLock: true,
          links: [{ type: 'Demo Video', url: 'https://orin.example/demo/green-transit' }],
          files: [{ name: 'green-transit-deck.pdf', path: 'submissions/evt-futurecraft/demo-student-2/green-transit-deck.pdf', size: '2.1 MB' }],
          versions: [{ timestamp: new Date().toISOString(), isFinalLock: true }],
          autoFilledProfile: { name: 'Diya Nair', email: 'diya@iitmadras.ac.in' },
        },
      ],
    },
    evaluationAssignments: [
      {
        id: 'assign-evt-futurecraft-demo-student-1',
        eventId: 'evt-futurecraft',
        eventTitle: 'Futurecraft AI Hackathon 2027',
        submissionUid: 'demo-student-1',
        evaluatorUid: 'demo-evaluator-1',
        projectName: 'Smart Campus Copilot (Team Pixel Labs)',
        status: 'Assigned',
        links: [{ type: 'GitHub', url: 'https://github.com/orin-demo/campus-copilot' }],
        files: [{ name: 'architecture-pitch.pdf', path: 'submissions/evt-futurecraft/demo-student-1/architecture-pitch.pdf' }],
      },
      {
        id: 'assign-evt-futurecraft-demo-student-2',
        eventId: 'evt-futurecraft',
        eventTitle: 'Futurecraft AI Hackathon 2027',
        submissionUid: 'demo-student-2',
        evaluatorUid: 'demo-evaluator-1',
        projectName: 'Green Transit Route Planner',
        status: 'Assigned',
        links: [{ type: 'Demo', url: 'https://github.com/orin-demo/green-transit' }],
        files: [{ name: 'green-transit-deck.pdf', path: 'submissions/evt-futurecraft/demo-student-2/green-transit-deck.pdf' }],
      },
    ],
    announcements: {
      'evt-futurecraft': [
        { id: 'ann-1', message: '**Prototype Submission** window is now open! Remember to lock your final links before the deadline.', pinned: true, createdAt: new Date().toISOString() },
      ],
    },
    emergencies: {},
    results: {},
    teams: {
      'team-pixel-labs': {
        id: 'team-pixel-labs',
        name: 'Pixel Labs',
        eventId: 'evt-futurecraft',
        leaderId: 'demo-student-1',
        inviteCode: 'PIXEL2027DEMO',
        memberIds: ['demo-student-1', 'demo-student-2'],
        tasks: [
          { id: 't1', title: 'Finalize prototype architecture', status: 'done' },
          { id: 't2', title: 'Record 2-minute demo walkthrough', status: 'in-progress' },
        ],
        links: [{ id: 'l1', title: 'GitHub Repo', url: 'https://github.com/orin-demo/campus-copilot' }],
        vault: [],
      },
    },
    teamMessages: {
      'team-pixel-labs': [
        { id: 'm1', userId: 'demo-student-2', displayName: 'Diya Nair', text: 'Uploaded the updated dataset benchmarks to our repo!', timestamp: new Date().toISOString() },
      ],
    },
    certificates: [
      {
        id: 'ORIN-demo-cert-2026',
        certId: 'ORIN-demo-cert-2026',
        eventId: 'evt-past-2026',
        userId: 'demo-student-1',
        eventTitle: 'ORIN Winter Buildathon 2026',
        participantName: 'Aarav Sharma',
        organizerName: 'IIT Madras',
        issuedAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
        verified: true,
        isManual: false,
      },
    ],
    notifications: {
      'demo-student-1': [
        { id: 'n1', title: 'Round opened: Prototype Submission', message: 'Futurecraft AI Hackathon 2027 has moved to Prototype Submission.', eventId: 'evt-futurecraft', read: false, createdAt: new Date().toISOString() },
        { id: 'n2', title: 'Registration approved', message: 'Your registration for Futurecraft AI Hackathon 2027 is approved.', eventId: 'evt-futurecraft', read: true, createdAt: new Date(Date.now() - 86_400_000).toISOString() },
      ],
    },
    achievements: [
      { id: 'ach-1', userId: 'demo-student-1', title: '1st Place — Campus AI Challenge', issuer: 'IIT Madras', date: '2026-09-12', type: 'Hackathon', description: 'Built an offline-first lecture summarizer.' },
    ],
    colleges: [
      { id: 'iit-madras', name: 'IIT Madras', adminUid: 'demo-college-admin-1', adminEmail: 'dean.campus@iitmadras.ac.in', status: 'Active', organizerCount: 2, eventCount: 3 },
      { id: 'nit-trichy', name: 'NIT Trichy', adminUid: 'demo-nit-admin', adminEmail: 'campus@nitt.edu', status: 'Active', organizerCount: 1, eventCount: 1 },
    ],
    collegeAdminRequests: [
      { id: 'req-vit', uid: 'demo-vit-rep', name: 'Vikram Patel', email: 'vikram@vit.ac.in', collegeName: 'VIT Chennai', collegeId: 'vit-chennai', designation: 'Technical Club Chair', note: 'Requesting campus admin console for annual tech fest.', status: 'Pending', requestedAt: new Date().toISOString() },
    ],
    flaggedEvents: [
      { id: 'flag-1', eventId: 'evt-systems-challenge', eventTitle: 'National Distributed Systems Challenge', institutionScope: 'NIT Trichy', reason: 'Verify prize pool sponsor terms listed in overview.', reporterId: 'demo-student-1', reporterEmail: 'aarav.student@iitmadras.ac.in', status: 'Open', createdAt: new Date().toISOString() },
    ],
    auditLogs: [
      { id: 'aud-1', action: 'college-admin-approved', actorId: 'demo-super-admin-1', actorEmail: 'root@orin.edu', targetId: 'demo-college-admin-1', institution: 'IIT Madras', note: 'Verified institutional domain', recordedAt: new Date(Date.now() - 5 * 86_400_000).toISOString() },
      { id: 'aud-2', action: 'organizer-approved', actorId: 'demo-college-admin-1', actorEmail: 'dean.campus@iitmadras.ac.in', targetId: 'demo-organizer-1', institution: 'IIT Madras', note: 'Faculty-endorsed coordinator', recordedAt: new Date(Date.now() - 4 * 86_400_000).toISOString() },
    ],
    tickets: [
      { id: 'tkt-1', subject: 'Team invite code refresh', description: 'Can organizers see team rosters before final submission?', status: 'Open' },
    ],
    privacyRequests: [],
  };
}

export function getDemoRole() {
  try {
    const role = sessionStorage.getItem(DEMO_ROLE_KEY);
    return role && DEMO_USERS[role] ? role : null;
  } catch {
    return null;
  }
}

export function isDemoMode() {
  return Boolean(getDemoRole());
}

export function setDemoRole(role) {
  if (!DEMO_USERS[role]) return null;
  sessionStorage.setItem(DEMO_ROLE_KEY, role);
  if (!sessionStorage.getItem(DEMO_STATE_KEY)) {
    sessionStorage.setItem(DEMO_STATE_KEY, JSON.stringify(createInitialState()));
  }
  window.dispatchEvent(new Event('orin-demo-change'));
  return DEMO_USERS[role];
}

export function exitDemoMode() {
  sessionStorage.removeItem(DEMO_ROLE_KEY);
  window.dispatchEvent(new Event('orin-demo-change'));
}

export function resetDemoState() {
  sessionStorage.setItem(DEMO_STATE_KEY, JSON.stringify(createInitialState()));
  window.dispatchEvent(new Event('orin-demo-change'));
}

export function getDemoAuthUser() {
  const role = getDemoRole();
  return role ? DEMO_USERS[role] : null;
}

function readState() {
  try {
    const raw = sessionStorage.getItem(DEMO_STATE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Fallback
  }
  const init = createInitialState();
  try {
    sessionStorage.setItem(DEMO_STATE_KEY, JSON.stringify(init));
  } catch {
    // Ignore storage quota
  }
  return init;
}

function writeState(state) {
  try {
    sessionStorage.setItem(DEMO_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export const demoApi = {
  getUserProfile(uid) {
    const s = readState();
    return s.users[uid] || { id: uid, uid, displayName: DEMO_USERS[getDemoRole()]?.displayName || 'Demo User', onboardingComplete: true, savedEvents: [], registeredEvents: [] };
  },
  updateUserProfile(uid, data) {
    const s = readState();
    s.users[uid] = { ...(s.users[uid] || { id: uid, uid }), ...data };
    writeState(s);
  },
  getAllUsers() {
    return Object.values(readState().users);
  },
  getAllEvents() {
    return readState().events.filter((e) => ['Active', 'Published', 'Registration Closed', 'In Progress', 'Completed'].includes(e.status));
  },
  getEvent(eventId) {
    return readState().events.find((e) => e.id === eventId) || null;
  },
  getEventRounds(eventId) {
    const ev = this.getEvent(eventId);
    return Array.isArray(ev?.rounds) ? ev.rounds : [];
  },
  saveEventRounds(eventId, rounds) {
    const s = readState();
    const ev = s.events.find((e) => e.id === eventId);
    if (ev) ev.rounds = rounds;
    writeState(s);
    return rounds;
  },
  getOrganizerEvents(uid) {
    return readState().events.filter((e) => e.organizerId === uid || (e.coOrganizerIds || []).includes(uid));
  },
  createEvent(uid, data) {
    const s = readState();
    const id = `evt-${Date.now()}`;
    s.events.unshift({
      ...data,
      id,
      organizerId: uid,
      registeredCount: 0,
      viewsCount: 0,
      currentRoundIndex: 0,
      status: 'Draft',
      lifecycleStatus: 'draft',
      viewCount: 0,
      coOrganizerIds: [],
      coOrganizerProfiles: [],
    });
    writeState(s);
    return id;
  },
  updateEvent(eventId, data) {
    const s = readState();
    const idx = s.events.findIndex((e) => e.id === eventId);
    if (idx !== -1) s.events[idx] = { ...s.events[idx], ...data };
    writeState(s);
  },
  publishEvent(eventId) {
    const event = this.getEvent(eventId);
    if (event?.status === 'Paused') {
      this.updateEventStatus(eventId, 'Published');
    } else if (event?.status === 'Draft') {
      this.updateEventStatus(eventId, 'Pending Approval');
    }
  },
  updateEventStatus(eventId, status) {
    this.updateEvent(eventId, { status, lifecycleStatus: status.toLowerCase().replaceAll(' ', '_') });
  },
  advanceEventRound(eventId, roundIndex = null) {
    const s = readState();
    const ev = s.events.find((e) => e.id === eventId);
    if (!ev) return null;
    const next = roundIndex !== null ? roundIndex : Math.min((ev.rounds?.length || 1) - 1, (ev.currentRoundIndex || 0) + 1);
    ev.currentRoundIndex = next;
    writeState(s);
    return { currentRoundIndex: next };
  },
  getEventRegistrations(eventId) {
    return readState().registrations[eventId] || [];
  },
  getUserRegistrations(uid) {
    const s = readState();
    const ids = new Set(s.users[uid]?.registeredEvents || []);
    Object.entries(s.registrations).forEach(([evId, list]) => {
      if (list.some((r) => r.userId === uid)) ids.add(evId);
    });
    return s.events.filter((e) => ids.has(e.id));
  },
  getEventRegistration(eventId, uid) {
    return (readState().registrations[eventId] || []).find((r) => r.userId === uid) || null;
  },
  registerForEvent(eventId, uid, registrationData) {
    const s = readState();
    if (!s.registrations[eventId]) s.registrations[eventId] = [];
    const existing = s.registrations[eventId].find((r) => r.userId === uid);
    if (existing) return existing;
    const ev = s.events.find((e) => e.id === eventId);
    const entry = {
      id: uid,
      userId: uid,
      eventId,
      status: 'Pending',
      checkedIn: false,
      registeredAt: new Date().toISOString(),
      formData: { registrationData },
      autoFilledProfile: {
        name: [registrationData.firstName, registrationData.lastName].filter(Boolean).join(' '),
        email: registrationData.email,
        institution: registrationData.institute,
        degreeProgram: registrationData.course,
        academicYear: registrationData.gradYear,
      },
    };
    s.registrations[eventId].push(entry);
    if (ev) ev.registeredCount = (ev.registeredCount || 0) + 1;
    if (s.users[uid]) {
      s.users[uid].registeredEvents = [...new Set([...(s.users[uid].registeredEvents || []), eventId])];
    }
    writeState(s);
    return entry;
  },
  cancelRegistration(eventId, uid) {
    const s = readState();
    const reg = (s.registrations[eventId] || []).find((r) => r.userId === uid);
    if (reg) reg.status = 'Cancelled';
    writeState(s);
  },
  updateRegistrationStatus(eventId, uid, status, note = '') {
    const s = readState();
    const reg = (s.registrations[eventId] || []).find((r) => r.userId === uid);
    if (reg) {
      reg.status = status;
      if (note) reg.organizerNote = note;
    }
    writeState(s);
  },
  bulkUpdateRegistrationStatus(eventId, userIds, status, note = '') {
    let updated = 0;
    userIds.forEach((uid) => {
      this.updateRegistrationStatus(eventId, uid, status, note);
      updated += 1;
    });
    return { updated, skipped: 0 };
  },
  checkInParticipant(eventId, uid) {
    const s = readState();
    const reg = (s.registrations[eventId] || []).find((r) => r.userId === uid);
    if (reg) reg.checkedIn = true;
    writeState(s);
  },
  getEventSubmissions(eventId) {
    return readState().submissions[eventId] || [];
  },
  submitProject(eventId, uid, payload) {
    const s = readState();
    if (!s.submissions[eventId]) s.submissions[eventId] = [];
    const idx = s.submissions[eventId].findIndex((x) => x.userId === uid);
    const prev = idx >= 0 ? s.submissions[eventId][idx] : { versions: [] };
    const next = {
      ...prev,
      ...payload,
      id: uid,
      userId: uid,
      eventId,
      status: payload.isFinalLock ? 'Submitted' : 'Draft',
      versions: [...(prev.versions || []), { ...payload, timestamp: new Date().toISOString() }],
      autoFilledProfile: { name: s.users[uid]?.displayName || uid },
    };
    if (idx >= 0) s.submissions[eventId][idx] = next;
    else s.submissions[eventId].push(next);
    writeState(s);
  },
  evaluateSubmission(eventId, uid, evaluation) {
    const s = readState();
    const sub = (s.submissions[eventId] || []).find((x) => x.userId === uid);
    if (sub) {
      sub.rubricScores = evaluation.rubricScores;
      sub.feedback = evaluation.feedback;
      sub.isShortlisted = evaluation.isShortlisted;
      sub.totalScore = Object.values(evaluation.rubricScores || {}).reduce((a, b) => a + Number(b || 0), 0);
      sub.status = evaluation.isShortlisted ? 'Shortlisted' : 'Evaluated';
    }
    writeState(s);
  },
  publishEventResults(eventId) {
    const s = readState();
    const ev = s.events.find((e) => e.id === eventId);
    if (ev) {
      ev.status = 'Completed';
      ev.resultsPublishedAt = new Date().toISOString();
    }
    const subs = [...(s.submissions[eventId] || [])].sort((a, b) => (b.totalScore || 0) - (a.totalScore || 0));
    s.results[eventId] = {};
    subs.forEach((sub, idx) => {
      s.results[eventId][sub.userId] = { rank: idx + 1, score: sub.totalScore || 0 };
    });
    writeState(s);
  },
  getEventResult(eventId, uid) {
    return readState().results[eventId]?.[uid] || null;
  },
  getEventMetrics(eventId) {
    const s = readState();
    const regs = s.registrations[eventId] || [];
    const subs = s.submissions[eventId] || [];
    const resMap = s.results[eventId] || {};
    return {
      requests: regs.length,
      approved: regs.filter((r) => r.status === 'Approved').length,
      attended: regs.filter((r) => r.checkedIn).length,
      projects: subs.filter((x) => x.isFinalLock).length,
      evaluated: subs.filter((x) => x.totalScore !== undefined).length,
      ranked: Object.keys(resMap).length,
    };
  },
  getEventDetailedMetrics(eventId) {
    const counts = this.getEventMetrics(eventId);
    const s = readState();
    const regs = s.registrations[eventId] || [];
    const subs = s.submissions[eventId] || [];
    const ev = s.events.find((e) => e.id === eventId);
    const shortlisted = subs.filter((x) => x.status === 'Shortlisted').length;
    const byYear = {};
    const byDomain = {};
    regs.forEach((r) => {
      const rd = r.formData?.registrationData || {};
      const y = rd.gradYear || '2027';
      const d = rd.domain || 'Engineering';
      byYear[y] = (byYear[y] || 0) + 1;
      byDomain[d] = (byDomain[d] || 0) + 1;
    });
    return {
      counts: { ...counts, shortlisted, certificates: s.certificates.filter((c) => c.eventId === eventId).length },
      trend: [{ date: futureIso(-2), count: Math.max(1, Math.floor(regs.length / 2)) }, { date: futureIso(0), count: regs.length }],
      funnel: [
        { stage: 'Registered', count: Math.max(ev?.registeredCount || 0, regs.length) },
        { stage: 'Approved', count: counts.approved },
        { stage: 'Submitted', count: counts.projects },
        { stage: 'Shortlisted', count: shortlisted },
        { stage: 'Completed / Recognized', count: counts.ranked },
      ],
      demographics: { byYear, byDomain, byStatus: {} },
    };
  },
  getAnnouncements(eventId) {
    return readState().announcements[eventId] || [];
  },
  postAnnouncement(eventId, organizerId, message, pinned) {
    const s = readState();
    if (!s.announcements[eventId]) s.announcements[eventId] = [];
    s.announcements[eventId].unshift({ id: `ann-${Date.now()}`, organizerId, message, pinned, createdAt: new Date().toISOString() });
    writeState(s);
  },
  toggleAnnouncementPin(eventId, annId, pinned) {
    const s = readState();
    const ann = (s.announcements[eventId] || []).find((a) => a.id === annId);
    if (ann) ann.pinned = !pinned;
    writeState(s);
  },
  getUserCertificates(uid) {
    return readState().certificates.filter((c) => c.userId === uid);
  },
  getUserCertificateForEvent(eventId, uid) {
    return readState().certificates.find((c) => c.eventId === eventId && c.userId === uid) || null;
  },
  issueCertificate(eventId, uid) {
    const s = readState();
    const existing = s.certificates.find((c) => c.eventId === eventId && c.userId === uid);
    if (existing) return existing.certId;
    const ev = s.events.find((e) => e.id === eventId);
    const certId = `ORIN-demo-${Date.now()}`;
    s.certificates.push({
      id: certId,
      certId,
      eventId,
      userId: uid,
      eventTitle: ev?.title || 'ORIN Event',
      participantName: s.users[uid]?.displayName || uid,
      organizerName: ev?.hostingCollege || 'ORIN',
      issuedAt: new Date().toISOString(),
      verified: true,
    });
    writeState(s);
    return certId;
  },
  bulkIssueCertificates(eventId) {
    const s = readState();
    const regs = (s.registrations[eventId] || []).filter((r) => r.status === 'Approved' && r.checkedIn);
    let issued = 0;
    regs.forEach((r) => {
      if (!s.certificates.some((c) => c.eventId === eventId && c.userId === r.userId)) {
        this.issueCertificate(eventId, r.userId);
        issued += 1;
      }
    });
    return { issued, existing: regs.length - issued, skipped: 0 };
  },
  verifyCertificate(certId) {
    return readState().certificates.find((c) => c.certId === certId) || null;
  },
  toggleSaveEvent(uid, eventId) {
    const s = readState();
    const user = s.users[uid];
    if (!user) return;
    const list = user.savedEvents || [];
    user.savedEvents = list.includes(eventId) ? list.filter((id) => id !== eventId) : [...list, eventId];
    writeState(s);
  },
  getUserSavedEvents(uid) {
    const s = readState();
    const ids = s.users[uid]?.savedEvents || [];
    return s.events.filter((e) => ids.includes(e.id));
  },
  getTeam(teamId) {
    return readState().teams[teamId] || null;
  },
  getTeamMessages(teamId) {
    return readState().teamMessages[teamId] || [];
  },
  sendTeamMessage(teamId, uid, displayName, text) {
    const s = readState();
    if (!s.teamMessages[teamId]) s.teamMessages[teamId] = [];
    s.teamMessages[teamId].push({ id: `msg-${Date.now()}`, userId: uid, displayName, text, timestamp: new Date().toISOString() });
    writeState(s);
  },
  getNotifications(uid) {
    return readState().notifications[uid] || [];
  },
  markNotificationRead(uid, id) {
    const s = readState();
    const n = (s.notifications[uid] || []).find((x) => x.id === id);
    if (n) n.read = true;
    writeState(s);
  },
  deleteNotification(uid, id) {
    const s = readState();
    s.notifications[uid] = (s.notifications[uid] || []).filter((x) => x.id !== id);
    writeState(s);
  },
  getUserAchievements(uid) {
    return readState().achievements.filter((a) => a.userId === uid);
  },
  getEvaluationQueue() {
    const s = readState();
    return (s.evaluationAssignments || []).map((item) => ({
      ...item,
      links: Array.isArray(item.links) ? item.links : [],
      files: Array.isArray(item.files) ? item.files : [],
    }));
  },
  assignProjectEvaluator(eventId, userId, email) {
    const s = readState();
    const ev = s.events.find((e) => e.id === eventId);
    const sub = (s.submissions[eventId] || []).find((x) => x.userId === userId);
    if (!s.evaluationAssignments) s.evaluationAssignments = [];
    const existing = s.evaluationAssignments.find((a) => a.eventId === eventId && a.submissionUid === userId);
    if (!existing) {
      s.evaluationAssignments.push({
        id: `assign-${eventId}-${userId}`,
        eventId,
        eventTitle: ev?.title || eventId,
        submissionUid: userId,
        evaluatorUid: 'demo-evaluator-1',
        evaluatorEmail: email,
        projectName: sub?.autoFilledProfile?.name || userId,
        status: 'Assigned',
        links: sub?.links || [],
        files: sub?.files || [],
      });
    }
    writeState(s);
    return { assigned: true };
  },
  submitAssignedEvaluation(eventId, submissionUid, evaluation) {
    const s = readState();
    const assignment = (s.evaluationAssignments || []).find(
      (a) => a.eventId === eventId && a.submissionUid === submissionUid,
    );
    if (evaluation?.action === 'conflict') {
      if (assignment) assignment.status = 'Conflict Reported';
      writeState(s);
      return { status: 'Conflict Reported' };
    }
    this.evaluateSubmission(eventId, submissionUid, evaluation);
    if (assignment) {
      assignment.status = evaluation?.isShortlisted ? 'Shortlisted' : 'Evaluated';
      assignment.rubricScores = evaluation?.rubricScores || {};
      assignment.totalScore = Object.values(evaluation?.rubricScores || {}).reduce((a, b) => a + Number(b || 0), 0);
      assignment.feedback = evaluation?.feedback || '';
    }
    writeState(s);
    return { status: assignment?.status || 'Evaluated' };
  },
  getGovernanceOverview() {
    const role = getDemoRole();
    const user = DEMO_USERS[role];
    const s = readState();
    const isAdmin = role === 'admin';
    const inst = isAdmin ? null : user?.verifiedInstitution || 'IIT Madras';
    const events = isAdmin ? s.events : s.events.filter((e) => e.institutionScope === inst || e.hostingCollege === inst);
    const applicants = Object.values(s.users)
      .filter((u) => u.organizerInterest && (isAdmin || u.institution === inst))
      .map((u) => ({ id: u.id, name: u.displayName, email: u.email, institution: u.institution }));
    const organizers = [
      { id: 'demo-organizer-1', name: 'Maya Krishnan', email: 'maya.organizer@iitmadras.ac.in', institution: 'IIT Madras' },
    ].filter((o) => isAdmin || o.institution === inst);
    return {
      institution: inst,
      stats: {
        totalEvents: events.length,
        totalRegistrations: events.reduce((acc, e) => acc + (e.registeredCount || 0), 0),
        activeOrganizers: organizers.length,
        verifiedColleges: s.colleges.filter((c) => c.status !== 'Suspended').length,
      },
      applicants,
      organizers,
      events,
      tickets: isAdmin ? s.tickets : [],
      accounts: isAdmin ? Object.values(s.users).map((u) => ({ id: u.id, email: u.email, role: u.id === 'demo-organizer-1' ? 'organizer' : 'participant', institution: u.institution, disabled: Boolean(u.disabled), canSuspend: true })) : [],
      privacyRequests: isAdmin ? s.privacyRequests : [],
      collegeAdminRequests: isAdmin ? s.collegeAdminRequests : [],
      colleges: isAdmin ? s.colleges : [],
      flaggedEvents: isAdmin ? s.flaggedEvents : [],
      audit: s.auditLogs,
    };
  },
  governanceAction(path, body = {}) {
    const s = readState();
    const actor = getDemoAuthUser();
    const log = (action, targetId, institution = null) => {
      s.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        action,
        actorId: actor?.uid || 'demo',
        actorEmail: actor?.email || 'demo@orin.edu',
        targetId,
        institution,
        note: body.note || null,
        recordedAt: new Date().toISOString(),
      });
    };
    const eventApproval = path.match(/^\/events\/([^/]+)\/approve$/);
    if (eventApproval) {
      const event = s.events.find((entry) => entry.id === eventApproval[1]);
      if (event?.lifecycleStatus === 'pending_approval') {
        event.status = 'Published';
        event.lifecycleStatus = 'published';
        log('event-approved', event.id, event.institutionScope);
      }
    }
    const mOrg = path.match(/^\/organizers\/([^/]+)\/(approve|reject|revoke)$/);
    if (mOrg) {
      const [, uid, action] = mOrg;
      if (s.users[uid]) s.users[uid].organizerInterest = false;
      log(`organizer-${action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'revoked'}`, uid, actor?.verifiedInstitution || 'IIT Madras');
    }
    const mColReq = path.match(/^\/college-admin\/([^/]+)\/(approve|reject)$/);
    if (mColReq) {
      const [, uid, action] = mColReq;
      const req = s.collegeAdminRequests.find((r) => r.id === uid);
      if (req) {
        req.status = action === 'approve' ? 'Approved' : 'Rejected';
        if (action === 'approve' && !s.colleges.some((c) => c.id === req.collegeId)) {
          s.colleges.push({ id: req.collegeId, name: req.collegeName, adminUid: uid, adminEmail: req.email, status: 'Active', organizerCount: 0, eventCount: 0 });
        }
        log(`college-admin-${action === 'approve' ? 'approved' : 'rejected'}`, uid, req.collegeName);
      }
    }
    const mColSusp = path.match(/^\/colleges\/([^/]+)\/suspension$/);
    if (mColSusp) {
      const col = s.colleges.find((c) => c.id === mColSusp[1]);
      if (col) {
        col.status = body.suspended ? 'Suspended' : 'Active';
        log(body.suspended ? 'college-suspended' : 'college-restored', col.id, col.name);
      }
    }
    const mFlag = path.match(/^\/flags\/([^/]+)\/resolve$/);
    if (mFlag) {
      const fl = s.flaggedEvents.find((f) => f.id === mFlag[1]);
      if (fl) {
        fl.status = body.action === 'dismiss' ? 'Dismissed' : 'Resolved';
        if (body.action === 'unpublish') {
          const ev = s.events.find((e) => e.id === fl.eventId);
          if (ev) ev.status = 'Paused';
        }
        log(body.action === 'dismiss' ? 'flag-dismissed' : 'flag-unpublished-event', fl.eventId, fl.institutionScope);
      }
    }
    const mPause = path.match(/^\/events\/([^/]+)\/pause$/);
    if (mPause) {
      const ev = s.events.find((e) => e.id === mPause[1]);
      if (ev) {
        ev.status = 'Paused';
        log('event-paused', ev.id, ev.institutionScope);
      }
    }
    const mTicket = path.match(/^\/tickets\/([^/]+)\/close$/);
    if (mTicket) {
      const t = s.tickets.find((x) => x.id === mTicket[1]);
      if (t) {
        t.status = 'Closed';
        log('ticket-closed', t.id);
      }
    }
    writeState(s);
  },
};
