# ORIN delivery matrix

The attached product reference lists 62 target screens. This matrix maps those requirements to repository functionality. Core paths marked **Available** still require the connected staging release checks. **Partial** identifies deployed code paths with substantial gaps. **Open** means the requested workflow is absent.

## Student

| Screen | Status | Coverage or gap |
|---|---|---|
| Today | Partial | Web shows distinct registration, watchlist, recent events, and round panels plus the three upcoming deadlines. Native dashboard parity remains open. |
| Opportunity radar | Partial | Published-event search and discovery. Web recommendations explain which profile skills and interests matched. Android recommendations and filter parity remain open. |
| Compare | Partial | Side-by-side comparison using current published records on web. Native parity remains open. |
| Calendar | Partial | Web month and week calendar uses saved event dates, round deadlines, and result timestamps. Native calendar remains open. Newly published rounds schedule opening and deadline notices. |
| Event details | Partial | Web offers conditional detail tabs, Markdown and saved rounds. Native discovery is available. Native event-detail parity remains open. |
| Registration | Available | Shared eligibility, capacity, consent, cancellation, waitlist and status rules. Custom registration fields remain open. |
| My journey | Available | Web and Android show authored rounds, registration status, results and credentials. Both support round-scoped project submissions. Web links to configured quizzes, interviews and team tools. |
| Team finder | Partial | Invitation-based creation and join. Skills matching and finder remain open. |
| Team workspace | Partial | Team membership and real-time chat. Web task and file features exceed Android coverage. |
| Campus circles | Partial | Existing web community features. Moderation and Android coverage remain open. |
| Live arena | Partial | QR passes, announcements and emergency records. Full native agenda and alert parity remain open. |
| Assessment | Open | No genuine assessment runner or autosave workflow. |
| Project studio | Available | Independent round drafts, files, history and final locks on both platforms. Qualifying rounds can require a shortlist before the next submission. |
| Skill passport | Partial | Verified PDFs and revocation. Structured competencies and evidence remain open. |
| Portfolio | Partial | Opt-in web portfolio and public projection. Android editor and complete showcase remain open. |
| Career bridge | Open | No verified careers integration or skill recommendations. |
| Inbox | Partial | Web drawer and Android Activity show registration, round opening and deadline, result and credential notices. Both support read status and event links. Device push delivery still needs staging verification. |
| Settings | Partial | Appearance, profile and privacy controls, export, deletion request. Automated erasure and full mobile parity remain open. |

## Organizer

| Screen | Status | Coverage or gap |
|---|---|---|
| Command centre | Partial | Owned events and operational counts. Native parity and alert scoring remain open. |
| Event architect | Partial | Web draft editor, duplication, ordered round builder, optional content, preview and publication. Native editor and configurable rubric authoring remain open. |
| Event management | Partial | Draft and published-content editing, publication, registration closure, start, round advancement, pause, deadline changes and archive. A full cancellation workflow remains open. |
| Readiness inspector | Partial | Server validates dates, venue, description, capacity, team sizes, and consecutive, time-bounded round definitions. Rubric readiness remains open. |
| Registration desk | Available | Web search, status filters, bulk decisions for up to 25 matching entries and CSV export. Decisions retain server-side seat and audit rules. |
| Teams | Partial | Shared membership. Full organizer roster and integrity controls remain open. |
| Live operations | Partial | Native QR scan and idempotent check-in. Native round management remains open. |
| Submissions | Available | Submission viewing and evaluations. Native organizer viewing parity remains open. |
| Judge allocation | Partial | Round-specific assignment and scope checks. Unscored assignments can be reassigned. Workload reporting remains open. |
| Evaluation studio | Partial | Server-validated six-factor rubric, private evaluator drafts, history, and round-specific shortlists and cutoffs. Configurable weights remain open. |
| Results | Available | Ranked publication and participant access on both clients. |
| Certificates | Partial | Issuance, PDF verification and revocation. Template editing remains open. |
| Communications | Partial | Web command center supports pinned updates shown in the student journey. Emergency records and some Android push paths exist. Templates and delivery status remain open. |
| Analytics | Partial | Per-event operational counts, seven-day registration history, recorded submissions and shortlist counts by round. Full multi-round conversion and feedback analysis remain open. |
| Sponsor studio | Open | No sponsor workflow. |
| Staff | Open | Verified same-college co-organizer invitations grant scoped operations for one event. Owners control event editing, publishing and credentials. |
| Impact report | Partial | Server-calculated per-event counts and CSV export. Longitudinal and feedback outcomes remain open. |
| Settings | Partial | Personal and theme settings. Organization settings remain open. |

## Evaluator

| Screen | Status | Coverage or gap |
|---|---|---|
| Dashboard | Partial | Assigned projects and statuses. Deadline overview remains open. |
| Review queue | Available | Assigned submissions are scope-checked on the server. Advanced filters remain open. |
| Submission review | Partial | Project links and files. Reviewer-friendly version comparison remains open. |
| Rubric studio | Partial | Fixed score criteria. Weighted rubrics and drafts remain open. |
| Feedback lab | Available | Persistent evaluator drafts, written feedback and final submission. |
| Conflicts | Available | Conflict declaration. Guided reassignment remains open. |
| History | Partial | Assignment status history. Amendments remain open. |
| Inbox | Partial | Shared web notifications. Evaluator-specific reminders remain open. |
| Settings | Partial | Shared settings and appearance. Evaluator-specific controls remain open. |

## Institution

| Screen | Status | Coverage or gap |
|---|---|---|
| Dashboard | Partial | Institution-scoped event monitor with registration and round progress. Cross-event student outcome reporting remains open. |
| Institution profile | Partial | Trusted institution scope and reviewed College Admin enrollment. College profile and representative editing remain open. |
| Approvals | Partial | College-scoped organizer approval, rejection, and revocation. Campus event approval remains open. |
| Campus network | Open | No organization network workflow. |
| Student outcomes | Open | No consolidated outcomes view. |
| Reports | Open | No institution aggregate reports or export. |
| Inbox | Partial | Shared web notifications. Dedicated approval alerts remain open. |
| Settings | Partial | Shared appearance. Membership and permission UI remain open. |

## Administrator

| Screen | Status | Coverage or gap |
|---|---|---|
| Command centre | Partial | Account, event, support and privacy queues. Full platform health metrics remain open. |
| Approvals | Partial | Super Admin reviews College Admin requests and issues scoped roles. College Admin reviews organizer requests. |
| Users and roles | Partial | Account suspension and restoration, verified college directory and audited suspension of college administrative operations. More granular role management remains open. |
| Event moderation | Partial | Audited event flags, flag dismissal, and unpublishing. Appeals and general case workflows remain open. |
| Trust centre | Partial | Audit history. Dedicated abuse reports and monitoring remain open. |
| Support | Partial | Ticket list and closure. Ownership and escalation remain open. |
| Platform analytics | Open | No comprehensive aggregate analytics. |
| Configuration | Open | No policy version or template control panel. |
| Settings | Partial | Shared appearance and privacy controls. Administrative security settings remain open. |
