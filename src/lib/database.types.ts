// Types for the Orin schema in supabase/migrations.
// Once all migrations are live, these can be regenerated with:
//   npx supabase gen types typescript --project-id <ref> > src/lib/database.types.ts

export type AppRole = 'student' | 'organizer' | 'college_admin' | 'super_admin'
export type CollegeStatus = 'active' | 'suspended'
export type RequestStatus = 'pending' | 'approved' | 'rejected'
export type FlagStatus = 'open' | 'dismissed' | 'actioned'
export type EventStatus =
  | 'draft'
  | 'pending_approval'
  | 'published'
  | 'registration_closed'
  | 'in_progress'
  | 'completed'
  | 'archived'
export type EventMode = 'online' | 'offline' | 'hybrid'
export type RoundType = 'submission' | 'quiz' | 'interview' | 'presentation' | 'offline' | 'other'
export type RegistrationStatus = 'pending' | 'approved' | 'rejected' | 'waitlisted' | 'withdrawn'

// Shapes of the structured event fields (stored as jsonb). Text fields are markdown.
export type ThemeTrack = { title: string; description?: string; image_url?: string }
export type EventDetails = {
  eligibility?: string
  rules?: string
  schedule?: string
  faqs?: { question: string; answer: string }[]
}
export type GalleryItem = { url: string; caption?: string }
export type Contact = { name: string; role?: string; email?: string; phone?: string }
export type Reward = { title: string; description?: string; amount?: string }

export type College = {
  id: string
  name: string
  slug: string
  city: string | null
  country: string | null
  logo_url: string | null
  status: CollegeStatus
  created_at: string
}

export type YearOfStudy = '1' | '2' | '3' | '4' | '5' | 'postgraduate' | 'phd' | 'alumni'

export type PersonResult = { id: string; full_name: string; avatar_url: string | null; headline: string | null; college: string | null; skills: string[] }

export type Profile = {
  id: string
  full_name: string
  avatar_url: string | null
  role: AppRole
  college_id: string | null
  department_id: string | null
  suspended_at: string | null
  suspended_reason: string | null
  terms_accepted_at: string | null
  age_confirmed_at: string | null
  headline: string | null
  bio: string | null
  skills: string[]
  year_of_study: YearOfStudy | null
  onboarded_at: string | null
  created_at: string
  updated_at: string
}

export type OrinEvent = {
  id: string
  college_id: string
  department_id: string | null
  created_by: string
  title: string
  summary: string | null
  category: string | null
  mode: EventMode
  venue: string | null
  banner_url: string | null
  starts_at: string | null
  ends_at: string | null
  registration_opens_at: string | null
  registration_closes_at: string | null
  team_min: number
  team_max: number
  capacity: number | null
  fee_amount: number | null
  fee_currency: string
  payment_instructions: string | null
  status: EventStatus
  about_text: string | null
  theme_tracks: ThemeTrack[]
  skills: string[]
  details: EventDetails
  gallery: GalleryItem[]
  contacts: Contact[]
  rewards: Reward[]
  about_host: string | null
  view_count: number
  published_at: string | null
  created_at: string
  updated_at: string
}

export type Round = {
  id: string
  event_id: string
  name: string
  type: RoundType
  starts_at: string | null
  ends_at: string | null
  instructions: string | null
  cutoff: number | null
  rubric: RubricCriterion[]
  quiz_minutes: number | null
  position: number
  created_at: string
}

export type RubricCriterion = { name: string; max: number }

export type Team = {
  id: string
  event_id: string
  name: string
  join_code: string
  leader_id: string
  created_at: string
}

export type TeamMember = { team_id: string; user_id: string; joined_at: string }

export type PaymentStatus = 'not_required' | 'awaiting' | 'paid' | 'refunded'

export type Registration = {
  id: string
  event_id: string
  user_id: string
  team_id: string | null
  status: RegistrationStatus
  answers: Record<string, unknown>
  checked_in_at: string | null
  payment_status: PaymentStatus
  payment_order_id: string | null
  payment_id: string | null
  amount_paid: number | null
  paid_at: string | null
  created_at: string
  updated_at: string
}

export type SavedList = { id: string; user_id: string; name: string; created_at: string }
export type SavedListItem = { list_id: string; event_id: string; created_at: string }
export type NotificationCategory = 'registration' | 'round_opened' | 'deadline' | 'results' | 'certificates' | 'team'
export type NotificationPreferences = { user_id: string; muted: NotificationCategory[]; updated_at: string }

export type WatchlistItem = { user_id: string; event_id: string; created_at: string }
export type RecentlyViewed = { user_id: string; event_id: string; viewed_at: string }

export type OrganizerRequest = {
  id: string
  user_id: string
  college_id: string
  club_name: string
  reason: string | null
  status: RequestStatus
  review_note: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
}

export type CollegeAdminRequest = {
  id: string
  user_id: string
  college_id: string | null
  college_name: string
  college_city: string | null
  designation: string
  proof_url: string | null
  status: RequestStatus
  review_note: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
}

export type EventFlag = {
  id: string
  event_id: string
  reporter_id: string
  reason: string
  status: FlagStatus
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
}

export type AuditEntry = {
  id: number
  actor_id: string | null
  action: string
  target_type: string
  target_id: string | null
  college_id: string | null
  meta: Record<string, unknown>
  created_at: string
}

export type Notification = {
  id: string
  user_id: string
  type: string
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}

export type CertificateKind = 'participation' | 'merit' | 'winner'
export type RoundOutcomeValue = 'pending' | 'advanced' | 'eliminated'

export type Score = {
  id: string
  submission_id: string
  judge_id: string
  criteria: Record<string, number>
  total: number
  comment: string | null
  created_at: string
}

export type EventOrganizer = { event_id: string; user_id: string; is_owner: boolean; added_at: string }

export type Submission = {
  id: string
  round_id: string
  registration_id: string
  content: string | null
  links: { label?: string; url: string }[]
  files: { name: string; path: string; bucket?: string; size?: number }[]
  submitted_at: string
  updated_at: string
}

export type RoundOutcome = {
  round_id: string
  registration_id: string
  outcome: RoundOutcomeValue
  decided_by: string | null
  decided_at: string | null
}

export type Announcement = {
  id: string
  event_id: string
  author_id: string
  title: string
  body: string
  created_at: string
}

export type Certificate = {
  id: string
  event_id: string
  user_id: string
  kind: CertificateKind
  title: string
  file_path: string | null
  verification_code: string
  issued_by: string | null
  issued_at: string
}

type Table<T, Required extends keyof T = never> = {
  Row: T
  Insert: Partial<T> & Pick<T, Required>
  Update: Partial<T>
  Relationships: []
}

type Fn<Args, Returns> = { Args: Args; Returns: Returns }

export type Database = {
  public: {
    Tables: {
      colleges: Table<College, 'name' | 'slug'>
      profiles: Table<Profile, 'id'>
      events: Table<OrinEvent, 'college_id' | 'title'>
      rounds: Table<Round, 'event_id' | 'name' | 'position'>
      teams: Table<Team, 'event_id' | 'name' | 'leader_id'>
      team_members: Table<TeamMember, 'team_id' | 'user_id'>
      team_channels: Table<TeamChannel, 'team_id' | 'name' | 'created_by'>
      team_messages: Table<TeamMessage, 'team_id' | 'channel_id' | 'body'>
      team_tasks: Table<TeamTask, 'team_id' | 'title'>
      team_files: Table<TeamFile, 'team_id' | 'name' | 'path'>
      team_activity: Table<TeamActivity>
      quiz_questions: Table<QuizQuestionRow, 'round_id' | 'position' | 'prompt' | 'options' | 'correct_index'>
      quiz_attempts: Table<QuizAttemptRow>
      opportunities: Table<Opportunity, 'title' | 'company'>
      applications: Table<Application, 'opportunity_id'>
      event_judges: Table<EventJudge, 'event_id' | 'user_id'>
      judge_conflicts: Table<JudgeConflict, 'submission_id' | 'reason'>
      score_drafts: Table<ScoreDraft, 'submission_id'>
      support_tickets: Table<SupportTicket, 'subject'>
      support_messages: Table<SupportMessage, 'ticket_id' | 'body'>
      circles: Table<Circle, 'name'>
      achievements: Table<Achievement, 'title'>
      saved_reports: Table<SavedReport, 'college_id' | 'name' | 'dataset'>
      departments: Table<Department, 'college_id' | 'name'>
      event_certificate_style: Table<CertificateStyleRow, 'event_id'>
      circle_members: Table<CircleMember, 'circle_id'>
      circle_posts: Table<CirclePost, 'circle_id' | 'title' | 'body'>
      circle_replies: Table<CircleReply, 'post_id' | 'body'>
      circle_votes: Table<CircleVote, 'post_id'>
      projects: Table<Project, 'name'>
      project_files: Table<ProjectFile, 'project_id' | 'name' | 'path'>
      project_versions: Table<ProjectVersion>
      registrations: Table<Registration, 'event_id' | 'user_id'>
      watchlist: Table<WatchlistItem, 'user_id' | 'event_id'>
      recently_viewed: Table<RecentlyViewed, 'user_id' | 'event_id'>
      organizer_requests: Table<OrganizerRequest, 'user_id' | 'college_id' | 'club_name'>
      college_admin_requests: Table<CollegeAdminRequest, 'user_id' | 'college_name' | 'designation'>
      notifications: Table<Notification, 'user_id' | 'type' | 'title'>
      submissions: Table<Submission, 'round_id' | 'registration_id'>
      round_outcomes: Table<RoundOutcome, 'round_id' | 'registration_id'>
      announcements: Table<Announcement, 'event_id' | 'author_id' | 'title'>
      certificates: Table<Certificate, 'event_id' | 'user_id' | 'title'>
      scores: Table<Score, 'submission_id' | 'judge_id'>
      event_organizers: Table<EventOrganizer, 'event_id' | 'user_id'>
      saved_lists: Table<SavedList, 'user_id' | 'name'>
      saved_list_items: Table<SavedListItem, 'list_id' | 'event_id'>
      notification_preferences: Table<NotificationPreferences, 'user_id'>
      event_flags: Table<EventFlag, 'event_id' | 'reporter_id' | 'reason'>
      audit_log: Table<AuditEntry>
      portfolio_settings: Table<PortfolioSettings, 'user_id'>
      portfolio_items: Table<PortfolioItem, 'user_id' | 'event_id'>
      portfolio_views: Table<PortfolioViews, 'user_id'>
      mentor_requests: Table<MentorRequest, 'college_id' | 'topic' | 'message'>
      platform_incidents: Table<PlatformIncident, 'title'>
      profile_details: Table<ProfileDetails>
    }
    Views: Record<string, never>
    Functions: {
      track_event_view: Fn<{ p_event: string }, undefined>
      mentor_claim: Fn<{ p_request: string }, undefined>
      mentor_answer: Fn<{ p_request: string; p_answer: string }, undefined>
      mentor_close: Fn<{ p_request: string }, undefined>
      set_report_schedule: Fn<{ p_report: string; p_schedule: ReportSchedule }, SavedReport>
      search_people: Fn<{ p_query: string; p_limit?: number }, PersonResult[]>
      organizer_set_payment: Fn<{ p_registration: string; p_status: string; p_reference?: string | null }, Registration>
      accept_terms: Fn<Record<string, never>, undefined>
      export_my_data: Fn<Record<string, never>, Record<string, unknown>>
      delete_my_account: Fn<Record<string, never>, 'deleted' | 'anonymised'>
      my_feedback: Fn<{ p_registration: string }, RoundFeedback[]>
      nps_can_ask: Fn<Record<string, never>, boolean>
      nps_submit: Fn<{ p_score: number; p_reason?: string | null }, undefined>
      nps_dismiss: Fn<Record<string, never>, undefined>
      admin_nps_summary: Fn<Record<string, never>, NpsSummary>
      review_achievement: Fn<{ p_id: string; p_approve: boolean; p_note?: string | null }, undefined>
      admin_system_health: Fn<Record<string, never>, SystemHealth>
      platform_status: Fn<Record<string, never>, PlatformStatus>
      admin_set_maintenance: Fn<{ p_on: boolean; p_message?: string }, undefined>
      admin_set_flag: Fn<{ p_flag: PlatformFlag; p_enabled: boolean }, undefined>
      admin_set_suspended: Fn<{ p_user: string; p_suspended: boolean; p_reason?: string | null }, undefined>
      admin_suspended: Fn<Record<string, never>, { id: string; suspended_at: string; suspended_reason: string | null }[]>
      department_rollup: Fn<Record<string, never>, DepartmentRollup[]>
      college_students: Fn<Record<string, never>, CollegeStudent[]>
      admin_users: Fn<{ p_search?: string | null; p_limit?: number }, AdminUser[]>
      set_user_role: Fn<{ p_user: string; p_role: AppRole; p_reason: string }, undefined>
      admin_platform_stats: Fn<Record<string, never>, PlatformStats>
      invite_judge: Fn<{ p_event: string; p_email: string }, undefined>
      respond_judge_invite: Fn<{ p_event: string; p_accept: boolean }, undefined>
      judge_queue: Fn<{ p_event: string }, JudgeQueueRow[]>
      declare_conflict: Fn<{ p_submission: string; p_reason: string }, undefined>
      submit_evaluation: Fn<{ p_submission: string; p_criteria: Record<string, number>; p_comment?: string }, Score>
      quiz_start: Fn<{ p_round: string }, QuizPayload>
      quiz_save: Fn<{ p_attempt: string; p_question: string; p_choice: number | null; p_flag?: boolean }, undefined>
      quiz_submit: Fn<{ p_attempt: string }, QuizPayload>
      event_leaderboard: Fn<{ p_event: string }, LeaderboardRow[]>
      save_project_version: Fn<{ p_project: string; p_label: string }, ProjectVersion>
      restore_project_version: Fn<{ p_version: string }, ProjectVersion>
      submit_project: Fn<{ p_project: string; p_round: string }, ProjectVersion>
      public_portfolio: Fn<{ p_user: string }, PublicPortfolio | null>
      portfolio_user_by_username: Fn<{ p_username: string }, string | null>
      record_portfolio_view: Fn<{ p_user: string }, undefined>
      change_my_college: Fn<{ p_college: string }, undefined>
      organizer_profile: Fn<{ p_user: string }, OrganizerProfile | null>
      event_registration_counts: Fn<{ p_events: string[] }, { event_id: string; registrations: number }[]>
      register_solo: Fn<{ p_event: string; p_answers?: Record<string, unknown> }, Registration>
      register_new_team: Fn<{ p_event: string; p_team_name: string; p_answers?: Record<string, unknown> }, Registration>
      register_join_team: Fn<{ p_join_code: string; p_answers?: Record<string, unknown> }, Registration>
      withdraw_registration: Fn<{ p_event: string }, Registration>
      transition_event_status: Fn<{ p_event: string; p_to: EventStatus; p_note?: string }, OrinEvent>
      review_organizer_request: Fn<{ p_request: string; p_approve: boolean; p_note?: string }, OrganizerRequest>
      review_college_admin_request: Fn<{ p_request: string; p_approve: boolean; p_note?: string }, CollegeAdminRequest>
      set_college_status: Fn<{ p_college: string; p_status: CollegeStatus; p_reason: string }, College>
      review_event_flag: Fn<{ p_flag: string; p_unpublish: boolean; p_note?: string }, EventFlag>
      revoke_organizer: Fn<{ p_user: string; p_reason: string }, undefined>
      save_rounds: Fn<{ p_event: string; p_rounds: Partial<Round>[] }, Round[]>
      check_in: Fn<
        { p_registration: string },
        { registration_id: string; full_name: string; team_name: string | null; already: boolean; checked_in_at: string }[]
      >
      add_co_organizer: Fn<{ p_event: string; p_email: string }, { user_id: string; full_name: string }[]>
      duplicate_event: Fn<{ p_event: string }, OrinEvent>
      set_round_outcomes: Fn<{ p_round: string; p_advanced: string[]; p_eliminated: string[] }, number>
      revoke_certificate: Fn<{ p_certificate: string; p_reason: string }, undefined>
      broadcast_announcement: Fn<{ p_event: string; p_title: string; p_body: string; p_urgent?: boolean }, number>
      certificate_style: Fn<{ p_event: string }, CertificateStyle[]>
      verify_certificate: Fn<
        { p_code: string },
        CertificateDetails[]
      >
      portfolio: Fn<
        { p_user: string },
        { event_id: string; event_title: string; college: string; starts_at: string | null; certificate_kinds: CertificateKind[] }[]
      >
    }
    Enums: {
      app_role: AppRole
      college_status: CollegeStatus
      request_status: RequestStatus
      flag_status: FlagStatus
      event_status: EventStatus
      event_mode: EventMode
      round_type: RoundType
      registration_status: RegistrationStatus
      certificate_kind: CertificateKind
      round_outcome: RoundOutcomeValue
    }
    CompositeTypes: Record<string, never>
  }
}

/** Public profile of an organizer and their club (organizer_profile RPC). */
export type OrganizerProfile = {
  user_id: string
  full_name: string
  avatar_url: string | null
  headline: string | null
  club_name: string
  college_id: string | null
  college_name: string | null
  college_city: string | null
  verified_at: string | null
  categories: string[]
  event_ids: string[]
  events_hosted: number
  participants: number
  certificates_issued: number
}

/** A certificate as the public verification lookup returns it. */
export type CertificateDetails = {
  title: string
  kind: CertificateKind
  recipient: string
  event_id: string
  event_title: string
  event_category: string | null
  college: string
  starts_at: string | null
  ends_at: string | null
  issuer: string | null
  issued_at: string
  verification_code: string
  revoked_at: string | null
}

export type CertificateAccent = 'gold' | 'iris' | 'teal' | 'ink'
export type CertificateStyle = { signatory_name: string | null; signatory_title: string | null; accent: CertificateAccent; note: string | null }
export type CertificateStyleRow = CertificateStyle & { event_id: string; updated_at: string }

export type PortfolioVisibility = 'public' | 'members' | 'private'
export type PortfolioTheme = 'iris' | 'teal' | 'ink' | 'amber'

export type PortfolioSettings = {
  user_id: string
  visibility: PortfolioVisibility
  theme: PortfolioTheme
  show_events: boolean
  show_certificates: boolean
  show_skills: boolean
  featured: string[]
  /** Readable link name for /p/<username>; null until the member picks one. */
  username: string | null
  updated_at: string
}

/** A featured event's picture, short description and project or code link (portfolio_items). */
export type PortfolioItem = {
  user_id: string
  event_id: string
  image_url: string | null
  summary: string | null
  link: string | null
  updated_at: string
}

export type PortfolioViews = { user_id: string; viewed_on: string; views: number }

export type PortfolioEvent = {
  event_id: string
  title: string
  category: string | null
  starts_at: string | null
  college: string
  kinds: CertificateKind[]
  awards: string[]
  featured: boolean
  image_url: string | null
  summary: string | null
  link: string | null
}

/** Everything a portfolio page shows (public_portfolio RPC). */
export type PublicPortfolio = {
  user_id: string
  full_name: string
  avatar_url: string | null
  headline: string | null
  bio: string | null
  college: string | null
  city: string | null
  skills: string[]
  settings: Omit<PortfolioSettings, 'user_id' | 'updated_at'>
  stats: { events: number; podiums: number; certificates: number; skills: number }
  events: PortfolioEvent[]
  certificates: { title: string; kind: CertificateKind; event_title: string; code: string }[]
  /** Achievements the student's college has verified. */
  achievements: { title: string; kind: AchievementKind; issuer: string | null; achieved_on: string | null; link: string | null }[]
}

export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high'

export type TeamChannel = { id: string; team_id: string; name: string; created_by: string | null; created_at: string }

export type TeamMessage = {
  id: string
  team_id: string
  channel_id: string
  author_id: string
  body: string
  file_id: string | null
  created_at: string
}

export type TeamTask = {
  id: string
  team_id: string
  title: string
  notes: string | null
  status: TaskStatus
  priority: TaskPriority
  assignee_id: string | null
  due_on: string | null
  created_by: string
  created_at: string
  updated_at: string
}

export type TeamFile = {
  id: string
  team_id: string
  folder: string | null
  name: string
  path: string
  size_bytes: number
  mime: string | null
  task_id: string | null
  uploaded_by: string
  created_at: string
}

export type TeamActivity = {
  id: number
  team_id: string
  actor_id: string | null
  kind: 'joined' | 'task_created' | 'task_done' | 'file_uploaded'
  subject: string
  created_at: string
}

export type RoundFeedback = {
  round_id: string
  round_name: string
  position: number
  outcome: RoundOutcomeValue
  average: number | null
  max: number | null
  judges: number
  rank: number | null
  of: number
  criteria: { name: string; max: number; average: number | null }[]
  comments: { label: string; comment: string }[]
}

export type LeaderboardRow = {
  rank: number
  entrant: string
  label: string
  total: number
  round_scores: Record<string, number>
  is_mine: boolean
}

export type Project = {
  id: string
  owner_id: string
  team_id: string | null
  event_id: string | null
  name: string
  pitch: string | null
  description: string | null
  track: string | null
  skills: string[]
  repo_url: string | null
  created_at: string
  updated_at: string
}

export type ProjectFile = {
  id: string
  project_id: string
  name: string
  path: string
  size_bytes: number
  mime: string | null
  uploaded_by: string
  created_at: string
}

export type ProjectSnapshot = {
  name: string
  pitch: string | null
  description: string | null
  track: string | null
  skills: string[]
  repo_url: string | null
  files: { name: string; path: string; size: number }[]
}

export type ProjectVersion = {
  id: string
  project_id: string
  number: number
  label: string
  snapshot: ProjectSnapshot
  created_by: string | null
  created_at: string
  submitted_round_id: string | null
}

export type PostKind = 'discussion' | 'question' | 'writeup'
export type Circle = { id: string; name: string; description: string | null; college_id: string | null; created_by: string; created_at: string }
export type CircleMember = { circle_id: string; user_id: string; is_moderator: boolean; joined_at: string }
export type CirclePost = { id: string; circle_id: string; author_id: string; kind: PostKind; title: string; body: string; created_at: string }
export type CircleReply = { id: string; post_id: string; author_id: string; body: string; created_at: string }
export type CircleVote = { post_id: string; user_id: string }

export type QuizQuestionRow = { id: string; round_id: string; position: number; prompt: string; options: string[]; correct_index: number; marks: number }
export type QuizQuestion = { id: string; position: number; prompt: string; options: string[]; marks: number }
export type QuizAttemptRow = { id: string; round_id: string; registration_id: string; started_at: string; deadline: string | null; answers: Record<string, number>; flagged: string[]; submitted_at: string | null; score: number | null; max_score: number | null }
export type QuizPayload = { attempt: Omit<QuizAttemptRow, 'registration_id'>; questions: QuizQuestion[] }

export type OpportunityKind = 'internship' | 'job' | 'research' | 'fellowship'
export type ApplicationStatus = 'applied' | 'shortlisted' | 'interview' | 'offered' | 'not_selected' | 'withdrawn'
export type Opportunity = { id: string; posted_by: string; event_id: string | null; title: string; company: string; location: string | null; kind: OpportunityKind; duration: string | null; compensation: string | null; description: string | null; skills: string[]; is_open: boolean; created_at: string }
export type Application = { id: string; opportunity_id: string; user_id: string; status: ApplicationStatus; note: string | null; interview_at: string | null; created_at: string }

export type JudgeStatus = 'invited' | 'accepted' | 'declined'
export type EventJudge = { event_id: string; user_id: string; status: JudgeStatus; invited_by: string | null; created_at: string }
export type JudgeConflict = { submission_id: string; judge_id: string; reason: string; created_at: string }
export type ScoreDraft = { submission_id: string; judge_id: string; criteria: Record<string, number>; comment: string | null; updated_at: string }
export type JudgeQueueRow = { submission_id: string; round_id: string; round_name: string; label: string; submitted_at: string; status: 'todo' | 'draft' | 'done' | 'conflict'; my_total: number | null }

export type AchievementKind = 'academic' | 'competition' | 'publication' | 'scholarship' | 'other'
export type AchievementStatus = 'pending' | 'verified' | 'rejected'
export type Achievement = {
  id: string
  user_id: string
  title: string
  kind: AchievementKind
  issuer: string | null
  achieved_on: string | null
  link: string | null
  details: string | null
  status: AchievementStatus
  reviewed_by: string | null
  reviewed_at: string | null
  review_note: string | null
  created_at: string
}
export type SystemHealth = {
  database_mb: number
  notifications_24h: number
  notifications_unread: number
  audit_24h: number
  events_awaiting_approval: number
  oldest_approval_hours: number | null
  organizer_requests_pending: number
  college_requests_pending: number
  open_flags: number
  open_tickets: number
  reminders_sent_24h: number
  last_reminder_at: string | null
  reminder_job_scheduled: boolean
  reminder_job_last_status: string | null
  reminder_job_last_run: string | null
}
export type SavedReport = {
  id: string
  college_id: string
  created_by: string
  name: string
  dataset: 'events' | 'students' | 'departments'
  hidden_columns: string[]
  search: string
  date_from: string | null
  date_to: string | null
  schedule: ReportSchedule
  next_run_at: string | null
  last_notified_at: string | null
  created_at: string
}
export type ReportSchedule = 'off' | 'weekly' | 'monthly'
export type PlatformFlag = 'circles' | 'careers'
/** The super admin view of the survey: score, trend, split by role, and the comments people left. */
export type NpsSummary = {
  total: number
  promoters: number
  passives: number
  detractors: number
  nps: number | null
  by_role: { role: AppRole; responses: number; nps: number }[]
  trend: { month: string; responses: number; nps: number }[]
  comments: { score: number; role: AppRole; reason: string; created_at: string }[]
}

export type PlatformStatus = { maintenance: boolean; maintenance_message: string; flags: Record<PlatformFlag, boolean> }
export type Department = { id: string; college_id: string; name: string; created_at: string }
export type DepartmentRollup = { id: string; name: string; students: number; events: number; completed_events: number; registrations: number; attended: number; certificates: number }
export type CollegeStudent = { id: string; full_name: string; headline: string | null; skills: string[]; joined_events: number; attended_events: number; certificates: number; last_activity: string | null }
export type AdminUser = { id: string; full_name: string; email: string; role: AppRole; college: string | null; created_at: string }
export type TicketCategory = 'account' | 'event' | 'certificate' | 'bug' | 'other'
export type TicketStatus = 'open' | 'waiting' | 'resolved'
export type SupportTicket = { id: string; user_id: string; category: TicketCategory; subject: string; status: TicketStatus; created_at: string; updated_at: string }
export type SupportMessage = { id: string; ticket_id: string; author_id: string; body: string; is_staff: boolean; created_at: string }
export type PlatformStats = {
  users_by_role: Partial<Record<AppRole, number>>
  colleges_by_status: Record<string, number>
  events_by_status: Record<string, number>
  registrations: number
  registrations_30d: number
  certificates: number
  open_tickets: number
  open_flags: number
}

export type MentorStatus = 'open' | 'claimed' | 'answered' | 'closed'
export type MentorRequest = {
  id: string
  requester_id: string
  college_id: string
  event_id: string | null
  topic: string
  message: string
  status: MentorStatus
  mentor_id: string | null
  answer: string | null
  answered_at: string | null
  created_at: string
}
export type IncidentSeverity = 'info' | 'minor' | 'major'
export type IncidentStatus = 'investigating' | 'identified' | 'monitoring' | 'resolved'
export type ProfileDetails = {
  user_id: string
  phone: string | null
  roll_number: string | null
  course: string | null
  graduation_year: number | null
  city: string | null
  github_url: string | null
  linkedin_url: string | null
  interests: string[]
  updated_at: string
}

export type PlatformIncident = {
  id: string
  title: string
  details: string | null
  severity: IncidentSeverity
  status: IncidentStatus
  started_at: string
  resolved_at: string | null
  created_by: string | null
  created_at: string
}
