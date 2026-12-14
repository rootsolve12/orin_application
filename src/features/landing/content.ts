// Every claim here describes something Orin does today. Anything not yet known is a marked placeholder.

export const NAV_LINKS = [
  { href: '#benefits', label: 'Benefits' },
  { href: '#how', label: 'How it works' },
  { href: '#faq', label: 'FAQ' },
] as const

export const ROLES = [
  {
    title: 'Students',
    body: 'Find events at your college and others, register alone or with a team, submit to each round and keep your certificates on one profile.',
  },
  {
    title: 'Organizers',
    body: 'Build the event page and its rounds, review registrations, assign judges, check people in and publish results.',
  },
  {
    title: 'College admins',
    body: 'Approve organizers and events before they go public, and see registrations and certificates across the college.',
  },
]

export const PROBLEM = {
  heading: 'One event, four different tools',
  before:
    'Registrations come in through a form, files through a chat group, scores through a spreadsheet and certificates out of a design tool. Each handover is a chance to lose a name or a file.',
  after:
    'The event page, rounds, entries, scores and certificates sit in one place, and each person only sees what their role allows.',
}

export type Benefit = { icon: 'register' | 'rounds' | 'judging' | 'checkin' | 'certificates'; title: string; body: string; detail: string }

export const BENEFITS: Benefit[] = [
  {
    icon: 'register',
    title: 'Registration',
    body: 'Students join alone or as a team with a join code. Organizers approve, waitlist or decline from one list.',
    detail: 'Solo or team, with a waitlist',
  },
  {
    icon: 'rounds',
    title: 'Rounds and deadlines',
    body: 'Add rounds for entries, file uploads or quizzes, each with its own deadline. Students see what is due next; announcements go to everyone registered.',
    detail: 'Entries, file uploads and quiz rounds',
  },
  {
    icon: 'judging',
    title: 'Blind judging',
    body: 'Judges see entries without names and score against criteria. A judge who knows an entrant can declare a conflict and step aside.',
    detail: 'Entries shown without names',
  },
  {
    icon: 'checkin',
    title: 'Check-in',
    body: 'Each approved student gets a QR pass. Organizers scan it on a phone and see who has arrived.',
    detail: 'QR passes and a scanner',
  },
  {
    icon: 'certificates',
    title: 'Certificates',
    body: 'Every certificate has a code that anyone can enter on a public page. A certificate issued by mistake can be revoked, and the page then says so.',
    detail: 'A public check for every certificate',
  },
]

export const STEPS = [
  {
    title: 'The college is approved',
    body: 'A college admin joins Orin, approves organizers and approves each event before it goes public.',
  },
  {
    title: 'Students take part',
    body: 'Students find the event, register, submit to each round and follow their own progress.',
  },
  {
    title: 'Results and certificates',
    body: 'Judges score, organizers publish results, and certificates land on each student’s profile.',
  },
]

export const PROOF = [
  {
    title: 'Rules are enforced by the database',
    body: 'Who can register, judge, score and issue certificates is checked in the database itself, so a hand-edited request gets the same answer as a screen.',
  },
  {
    title: 'Email is confirmed',
    body: 'New accounts confirm their email with a one-time code before they can sign in.',
  },
  {
    title: 'Your data',
    body: 'Students can download everything Orin holds about them, or delete their account, from Settings.',
  },
]

export const FAQ = [
  {
    q: 'Who is Orin for?',
    a: 'Colleges and universities that host events such as hackathons, workshops, fests and competitions, and the students who take part in them.',
  },
  {
    q: 'How does a college start using Orin?',
    a: 'A college admin asks to represent the college. Once approved, the admin approves organizers and their events, and can see reports across the whole college.',
  },
  {
    q: 'What does it cost?',
    a: 'Creating an account is free and no payment details are asked for. Some events charge an entry fee, set by the organizer and shown on the event page. Pricing for colleges has not been announced.',
  },
  {
    q: 'Who can see a student’s entry?',
    a: 'The student’s team, the organizers of that event and the judges assigned to it. Judges see entries without names.',
  },
  {
    q: 'How can someone check a certificate is real?',
    a: 'Every certificate has a verification code. Entering it on Orin’s public verify page shows who it was issued to and by whom, and shows clearly if it has been revoked.',
  },
  {
    q: 'Is there an Android app?',
    a: 'Yes, a native Android app is built, with events, registration, rounds, check in and judging. It is not on the Play Store yet.',
  },
  {
    q: 'What data does Orin collect?',
    a: 'Only what its features need, such as your name, email, college and what you submit. Orin uses no advertising or analytics trackers and does not sell personal data. You must be 16 or older to sign up.',
  },
  {
    q: 'Can I delete my account?',
    a: 'Yes, at any time from Settings. You can also download your data first.',
  },
]
