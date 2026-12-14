// Sample rows for visual checks only. The app never ships these: the preview script serves them in
// place of Supabase so each page can be screenshotted signed in as any role.
const day = 86400000
const iso = (offsetDays) => new Date(Date.now() + offsetDays * day).toISOString()

export const COLLEGE = '11111111-1111-1111-1111-111111111111'
export const USER = '22222222-2222-2222-2222-222222222222'

export function profile(role) {
  return {
    id: USER, full_name: 'Meera Iyer', avatar_url: null, role, college_id: COLLEGE,
    headline: 'CS undergrad · ML and climate tech', bio: null, skills: ['Python', 'React', 'ML'],
    onboarded_at: iso(-30), created_at: iso(-30), updated_at: iso(-1),
  }
}

const ev = (id, title, status, start, extra = {}) => ({
  id, college_id: COLLEGE, created_by: USER, title, summary: 'Build something that matters in 36 hours.',
  category: 'Hackathon', status, mode: 'hybrid', venue: 'Main Auditorium', starts_at: iso(start), ends_at: iso(start + 2),
  registration_opens_at: iso(-10), registration_closes_at: iso(start - 1), capacity: 300, team_min: 2, team_max: 4,
  banner_url: null, description: 'A long description.', theme_tracks: [], details: {}, gallery: [], contacts: [], rewards: [],
  about_host: null, created_at: iso(-20), updated_at: iso(-2), ...extra,
})

export const TABLES = {
  colleges: [{ id: COLLEGE, name: 'Northfield Institute', slug: 'northfield', city: 'Pune', country: 'India', logo_url: null, status: 'active', created_at: iso(-100) }],
  events: [
    ev('e1', 'HackNova 2027', 'in_progress', -1),
    ev('e2', 'Build Night #42', 'published', 6),
    ev('e3', 'Robo Rumble', 'draft', 20),
    ev('e4', 'CodeRelay Qualifier', 'pending_approval', 12),
    ev('e5', 'Data Dash', 'published', 9, { category: 'Competition', mode: 'online', rewards: [{ title: 'Winner', amount: '₹60,000' }], summary: 'Python and SQL analytics sprint' }),
    ev('e6', 'Quantum Computing Workshop', 'published', 5, { category: 'Workshop', mode: 'online', team_max: 1, team_min: 1 }),
  ],
  teams: [{ id: 't1', event_id: 'e1', name: 'Byte Me', join_code: 'K7Q2M9XA', leader_id: USER, created_at: iso(-9) }],
  team_members: [USER, 'p2', 'p3', 'p4'].map((u, i) => ({ team_id: 't1', user_id: u, joined_at: iso(-9 + i) })),
  team_channels: [
    { id: 'ch1', team_id: 't1', name: 'general', created_by: USER, created_at: iso(-9) },
    { id: 'ch2', team_id: 't1', name: 'round-2', created_by: USER, created_at: iso(-5) },
    { id: 'ch3', team_id: 't1', name: 'hardware', created_by: 'p3', created_at: iso(-4) },
  ],
  team_messages: [
    { id: 'm1', team_id: 't1', channel_id: 'ch1', author_id: 'p3', body: 'Calibration finished on all 6 sensors. Drift is under 2% now.', file_id: null, created_at: iso(-0.3) },
    { id: 'm2', team_id: 't1', channel_id: 'ch1', author_id: 'p2', body: "Nice. I'll re-record the demo segment with the live dashboard.", file_id: null, created_at: iso(-0.29) },
    { id: 'm3', team_id: 't1', channel_id: 'ch1', author_id: USER, body: 'I pushed the anomaly model v0.4.2. Kabir, can you write the architecture note tonight? Template is in Files.', file_id: 'f3', created_at: iso(-0.25) },
    { id: 'm4', team_id: 't1', channel_id: 'ch1', author_id: 'p4', body: 'Deck v2 is up. I added the cost slide: ₹900 per node.', file_id: null, created_at: iso(-0.2) },
  ],
  team_tasks: [
    ['k1', 'Architecture note', 'todo', 'high', 'p3', 2],
    ['k2', 'Final review by lead', 'todo', 'high', USER, 2],
    ['k3', 'Order spare sensors', 'todo', 'low', 'p3', 7],
    ['k4', 'Re-record demo with live dashboard', 'in_progress', 'medium', 'p2', 1],
    ['k5', 'Edge-case tests for anomaly model', 'in_progress', 'medium', USER, 1],
    ['k6', 'Pitch deck v2', 'review', 'medium', 'p4', 2],
    ['k7', 'Repository cleanup', 'done', 'medium', USER, null],
    ['k8', 'Sensor calibration', 'done', 'medium', 'p3', null],
  ].map(([id, title, status, priority, assignee_id, due]) => ({
    id, team_id: 't1', title, notes: null, status, priority, assignee_id, due_on: due === null ? null : iso(due).slice(0, 10),
    created_by: USER, created_at: iso(-5), updated_at: iso(-1),
  })),
  team_files: [
    { id: 'f1', team_id: 't1', folder: 'round-2', name: 'demo-v3.mp4', path: 't1/a-demo-v3.mp4', size_bytes: 184 * 1024 * 1024, mime: 'video/mp4', task_id: null, uploaded_by: 'p2', created_at: iso(-0.1) },
    { id: 'f2', team_id: 't1', folder: 'round-2', name: 'FloodLine-pitch-v2.pdf', path: 't1/b-pitch.pdf', size_bytes: 6.2 * 1024 * 1024, mime: 'application/pdf', task_id: 'k6', uploaded_by: 'p4', created_at: iso(-0.2) },
    { id: 'f3', team_id: 't1', folder: null, name: 'architecture-note-template.md', path: 't1/c-arch.md', size_bytes: 4096, mime: 'text/markdown', task_id: 'k1', uploaded_by: USER, created_at: iso(-1) },
    { id: 'f4', team_id: 't1', folder: 'hardware', name: 'sensor-calibration.csv', path: 't1/d-cal.csv', size_bytes: 1.1 * 1024 * 1024, mime: 'text/csv', task_id: null, uploaded_by: 'p3', created_at: iso(-3) },
  ],
  team_activity: [
    { id: 4, team_id: 't1', actor_id: 'p2', kind: 'file_uploaded', subject: 'demo-v3.mp4', created_at: iso(-0.1) },
    { id: 3, team_id: 't1', actor_id: 'p4', kind: 'task_done', subject: 'Pitch deck v1', created_at: iso(-0.2) },
    { id: 2, team_id: 't1', actor_id: 'p3', kind: 'task_created', subject: 'Order spare sensors', created_at: iso(-1) },
    { id: 1, team_id: 't1', actor_id: 'p4', kind: 'joined', subject: 'the team', created_at: iso(-6) },
  ],
  registrations: [
    { id: 'r1', event_id: 'e1', user_id: USER, team_id: 't1', status: 'approved', answers: {}, checked_in_at: null, created_at: iso(-9), updated_at: iso(-9) },
    { id: 'r2', event_id: 'e2', user_id: USER, team_id: null, status: 'pending', answers: {}, checked_in_at: null, created_at: iso(-3), updated_at: iso(-3) },
  ],
  notifications: [
    { id: 'n1', user_id: USER, type: 'registration_approved', title: 'HackNova 2027: you are in', body: 'Your registration was approved. Round 1 opens Friday.', link: '/events/e1', read_at: null, created_at: iso(-0.01) },
    { id: 'n2', user_id: USER, type: 'deadline_24h', title: 'Build Night #42 closes in 24 hours', body: 'Submit your project before 23:59.', link: '/events/e2/workspace', read_at: null, created_at: iso(-0.2) },
    { id: 'n3', user_id: USER, type: 'certificate_issued', title: 'Certificate issued', body: 'Your Design Sprint certificate is ready.', link: '/certificates', read_at: iso(-1), created_at: iso(-3) },
  ],
  rounds: [
    { id: 'ro1', event_id: 'e1', name: 'Ideas', type: 'submission', starts_at: iso(-6), ends_at: iso(-2), instructions: null, cutoff: null, rubric: [], position: 1, created_at: iso(-20) },
    { id: 'ro2', event_id: 'e1', name: 'Prototype review', type: 'submission', starts_at: iso(-1), ends_at: iso(2.6), instructions: null, cutoff: null, rubric: [], position: 2, created_at: iso(-20) },
  ],
  round_outcomes: [{ round_id: 'ro1', registration_id: 'r1', outcome: 'advanced', decided_by: null, decided_at: iso(-1) }],
  saved_lists: [{ id: 'l1', user_id: USER, name: 'Summer goals', created_at: iso(-5) }],
  saved_list_items: [],
  watchlist: [
    { user_id: USER, event_id: 'e2', created_at: iso(-2) },
    { user_id: USER, event_id: 'e4', created_at: iso(-4) },
  ],
  recently_viewed: [],
  organizer_requests: [],
  college_admin_requests: [],
  event_flags: [],
  audit_log: [],
  portfolio_views: [{ user_id: USER, viewed_on: iso(-3).slice(0, 10), views: 41 }, { user_id: USER, viewed_on: iso(-40).slice(0, 10), views: 28 }],
  certificates: [
    { id: 'c1', event_id: 'e4', user_id: USER, kind: 'winner', title: '1st place', file_path: null, verification_code: 'A1B2C3D4E5F60718', issued_by: USER, issued_at: iso(-30) },
    { id: 'c2', event_id: 'e3', user_id: USER, kind: 'participation', title: 'Participation', file_path: null, verification_code: 'FFEE001122334455', issued_by: USER, issued_at: iso(-60) },
  ],
  announcements: [],
  event_organizers: [{ event_id: 'e1', user_id: USER, is_owner: true, created_at: iso(-20) }],
}

export const RPC = {
  public_portfolio: {
    user_id: USER, full_name: 'Meera Iyer', avatar_url: null, headline: 'ML engineer building climate tools that work offline',
    bio: '3rd-year CSE at Northfield. I like problems where a cheap sensor and a careful model beat an expensive one.',
    college: 'Northfield Institute', city: 'Pune', skills: ['Python', 'Machine learning', 'React', 'IoT', 'Pitching'],
    settings: { visibility: 'public', theme: 'iris', show_events: true, show_certificates: true, show_skills: true, featured: ['e4'] },
    stats: { events: 2, podiums: 1, certificates: 2, skills: 5 },
    events: [
      { event_id: 'e4', title: 'CodeRelay Qualifier', category: 'Hackathon', starts_at: iso(-34), college: 'Northfield Institute', kinds: ['winner'], awards: ['1st place'], featured: true },
      { event_id: 'e3', title: 'Robo Rumble', category: 'Competition', starts_at: iso(-64), college: 'Northfield Institute', kinds: ['participation'], awards: [], featured: false },
    ],
    certificates: [
      { title: '1st place', kind: 'winner', event_title: 'CodeRelay Qualifier', code: 'A1B2C3D4E5F60718' },
      { title: 'Participation', kind: 'participation', event_title: 'Robo Rumble', code: 'FFEE001122334455' },
    ],
  },
  verify_certificate: [{
    title: '1st place', kind: 'winner', recipient: 'Meera Iyer', event_id: 'e4', event_title: 'CodeRelay 2026',
    event_category: 'Hackathon', college: 'Northfield Institute', starts_at: iso(-34), ends_at: iso(-32),
    issuer: 'Arjun Rao', issued_at: iso(-30), verification_code: 'A1B2C3D4E5F60718',
  }],
  organizer_profile: {
    user_id: USER, full_name: 'Arjun Rao', avatar_url: null, headline: null,
    club_name: 'Northfield Coding Club', college_id: COLLEGE, college_name: 'Northfield Institute', college_city: 'Pune',
    verified_at: '2026-03-04T10:00:00Z', categories: ['Hackathon', 'Workshop'],
    event_ids: ['e1', 'e2', 'e3', 'e4'], events_hosted: 4, participants: 1284, certificates_issued: 612,
  },
}

export const PEOPLE = [
  ['p2', 'Aarav Shah'], ['p3', 'Kabir Menon'], ['p4', 'Riya Desai'],
].map(([id, full_name]) => ({ ...profile('student'), id, full_name, headline: null }))

// Campus Circles, Skill Passport, Career Bridge, Project Studio, quiz and results samples.
Object.assign(TABLES, {
  circles: [
    { id: 'c1', name: 'Climate Tech Builders', description: 'For students building climate and sustainability tech. Be kind; share sources; no recruiting spam.', college_id: null, created_by: 'p2', created_at: iso(-30) },
    { id: 'c2', name: 'Open Source Pune', description: 'Contribute together.', college_id: null, created_by: USER, created_at: iso(-12) },
  ],
  circle_members: [{ circle_id: 'c1', user_id: USER, is_moderator: false }, { circle_id: 'c1', user_id: 'p2', is_moderator: true }, { circle_id: 'c1', user_id: 'p3', is_moderator: false }, { circle_id: 'c2', user_id: USER, is_moderator: true }],
  circle_posts: [
    { id: 'cp1', circle_id: 'c1', author_id: 'p2', kind: 'question', title: 'Looking for rainfall datasets for Pune wards (2015–2025)?', body: 'IMD publishes district-level data but ward-level is tough. Anyone found a reliable source for HackNova?', created_at: iso(-0.1) },
    { id: 'cp2', circle_id: 'c1', author_id: 'p3', kind: 'writeup', title: 'What we learned calibrating ₹900 water-level sensors', body: 'Ultrasonic sensors drift with temperature; we compensated with a DS18B20 reading.', created_at: iso(-1) },
  ],
  circle_replies: [{ id: 'cr1', post_id: 'cp2', author_id: 'p2', body: 'Great write-up. Quantify the false-alarm rate for judges.', created_at: iso(-0.8) }],
  circle_votes: [{ post_id: 'cp2', user_id: 'p2' }, { post_id: 'cp2', user_id: USER }, { post_id: 'cp1', user_id: 'p3' }],
  opportunities: [
    { id: 'op1', posted_by: 'p2', event_id: 'e1', title: 'ML Intern · Grid Forecasting', company: 'GreenGrid Energy', location: 'Pune · Hybrid', kind: 'internship', duration: '6 months', compensation: '₹40,000/mo', description: null, skills: ['Python', 'ML'], is_open: true, created_at: iso(-3) },
    { id: 'op2', posted_by: 'p2', event_id: null, title: 'IoT Research Assistant', company: 'UrbanRain Labs', location: 'Bengaluru', kind: 'research', duration: '3 months', compensation: '₹25,000/mo', description: null, skills: ['IoT', 'C++', 'Python'], is_open: true, created_at: iso(-4) },
  ],
  applications: [{ id: 'ap1', opportunity_id: 'op2', user_id: USER, status: 'applied', note: null, interview_at: null, created_at: iso(-1) }],
  certificates: [
    { id: 'ce1', event_id: 'e5', user_id: USER, kind: 'participation', title: 'Data Dash', file_path: null, verification_code: 'ORIN-AAAA-1111', issued_by: 'p2', issued_at: iso(-20) },
  ],
})
for (const e of TABLES.events) if (e.id === 'e5') e.skills = ['Python', 'SQL']
for (const e of TABLES.events) e.skills ??= []
RPC.quiz_start = {
  attempt: { id: 'qa1', round_id: 'ro2', started_at: iso(-0.01), deadline: new Date(Date.now() + 12.7 * 60000).toISOString(), answers: { q1: 1 }, flagged: ['q2'], submitted_at: null, score: null, max_score: null },
  questions: [
    { id: 'q1', position: 1, prompt: 'A sensor reports water level every 5 minutes. Which approach best detects a sudden rise while ignoring single-reading noise?', options: ['Alert when any reading exceeds a fixed threshold', 'Alert when the rolling median of the last 3 readings rises more than 15 cm in 15 minutes', 'Alert when the daily mean exceeds the monthly mean', 'Alert when two sensors disagree by more than 5 cm'], marks: 4 },
    { id: 'q2', position: 2, prompt: 'Second question?', options: ['Yes', 'No'], marks: 2 },
  ],
}
TABLES.event_judges = [{ event_id: 'e1', user_id: USER, status: 'accepted', invited_by: 'p2', created_at: iso(-3) }, { event_id: 'e2', user_id: USER, status: 'invited', invited_by: 'p2', created_at: iso(-1) }]
RPC.judge_queue = [
  { submission_id: 's1', round_id: 'ro2', round_name: 'Prototype review', label: 'Entry 7F3A', submitted_at: iso(-0.5), status: 'todo', my_total: null },
  { submission_id: 's2', round_id: 'ro2', round_name: 'Prototype review', label: 'Entry B21C', submitted_at: iso(-0.4), status: 'done', my_total: 41 },
  { submission_id: 's3', round_id: 'ro2', round_name: 'Prototype review', label: 'Entry 90DE', submitted_at: iso(-0.3), status: 'conflict', my_total: null },
]
TABLES.submissions = [{ id: 's1', round_id: 'ro2', registration_id: 'rx', content: 'Offline-first flood sensor network with a rolling-median alert.', links: [{ url: 'https://github.com/example/floodline', label: 'Repository' }], files: [{ name: 'architecture.pdf', path: 'p/architecture.pdf' }], submitted_at: iso(-0.5), updated_at: iso(-0.5) }]
RPC.college_students = [
  { id: 'p2', full_name: 'Aarav Shah', headline: 'Backend and data', skills: ['Python'], joined_events: 3, attended_events: 2, certificates: 2, last_activity: iso(-2) },
  { id: 'p3', full_name: 'Kabir Menon', headline: null, skills: ['IoT', 'C++'], joined_events: 0, attended_events: 0, certificates: 0, last_activity: null },
]
RPC.admin_users = [
  { id: 'p2', full_name: 'Aarav Shah', email: 'aarav@northfield.edu', role: 'organizer', college: 'Northfield Institute', created_at: iso(-60) },
  { id: 'p3', full_name: 'Kabir Menon', email: 'kabir@northfield.edu', role: 'student', college: 'Northfield Institute', created_at: iso(-30) },
]
RPC.admin_platform_stats = { users_by_role: { student: 120, organizer: 9, college_admin: 3, super_admin: 1 }, colleges_by_status: { active: 4, pending: 1 }, events_by_status: { published: 6, in_progress: 2, completed: 11 }, registrations: 980, registrations_30d: 240, certificates: 610, open_tickets: 3, open_flags: 1 }
TABLES.support_tickets = [{ id: 'tk1', user_id: USER, category: 'certificate', subject: 'Certificate missing for Data Dash', status: 'waiting', created_at: iso(-2), updated_at: iso(-1) }]
TABLES.support_messages = [
  { id: 'sm1', ticket_id: 'tk1', author_id: USER, body: 'I attended but see no certificate.', is_staff: false, created_at: iso(-2) },
  { id: 'sm2', ticket_id: 'tk1', author_id: 'p2', body: 'We have asked the organizer to reissue it.', is_staff: true, created_at: iso(-1) },
]
