import { ForgotPassword } from '@/pages/public/ForgotPassword'
import { Contact, Cookies, Privacy, Refunds, Terms } from '@/pages/public/Legal'
import { Navigate, createBrowserRouter } from 'react-router'
import { LandingEntry, RedirectIfSignedIn, RequireOnboarding, RequireRole } from '@/auth/guards'
import { BrowseShell } from '@/layouts/BrowseShell'
import { CollegeAdminShell, OrganizerShell, StudentShell, SuperAdminShell } from '@/layouts/shells'
import { AREA_ROLES } from '@/lib/roles'
import { HostRules } from '@/layouts/HostRules'
import { AdminDashboard } from '@/pages/admin/AdminDashboard'
import { AuditLog } from '@/pages/admin/AuditLog'
import { CollegeRequests } from '@/pages/admin/CollegeRequests'
import { Colleges } from '@/pages/admin/Colleges'
import { Moderation } from '@/pages/admin/Moderation'
import { CollegeDashboard } from '@/pages/college/CollegeDashboard'
import { CollegeEvents } from '@/pages/college/CollegeEvents'
import { CollegeOrganizers } from '@/pages/college/CollegeOrganizers'
import { OrganizerRequests } from '@/pages/college/OrganizerRequests'
import { NotFound } from '@/pages/NotFound'
import { CheckInScanner } from '@/pages/organizer/CheckInScanner'
import { CommandCenter } from '@/pages/organizer/CommandCenter'
import { ImpactReport } from '@/pages/organizer/ImpactReport'
import { EventWizard } from '@/pages/organizer/EventWizard'
import { OrganizerOverview } from '@/pages/organizer/OrganizerOverview'
import { Landing } from '@/pages/public/Landing'
import { Onboarding } from '@/pages/public/Onboarding'
import { SignIn } from '@/pages/public/SignIn'
import { StaffSignIn } from '@/pages/staff/StaffSignIn'
import { SignUp } from '@/pages/public/SignUp'
import { Trust } from '@/pages/public/Trust'
import { VerifyCertificate } from '@/pages/public/VerifyCertificate'
import { BecomeOrganizer } from '@/pages/student/BecomeOrganizer'
import { CalendarPage } from '@/pages/student/CalendarPage'
import { Certificates } from '@/pages/student/Certificates'
import { ProfilePage } from '@/pages/student/ProfilePage'
import { MyProfile } from '@/pages/student/MyProfile'
import { People } from '@/pages/student/People'
import { Workspace } from '@/pages/student/Workspace'
import { Compare } from '@/pages/student/Compare'
import { EventDetail } from '@/pages/student/EventDetail'
import { Inbox } from '@/pages/student/Inbox'
import { Journey } from '@/pages/student/Journey'
import { NotificationSettings } from '@/pages/student/NotificationSettings'
import { PrivacySettings } from '@/pages/student/PrivacySettings'
import { RegisterPage } from '@/pages/student/RegisterPage'
import { Saved } from '@/pages/student/Saved'
import { Explore, ExploreSearch } from '@/pages/student/Explore'
import { OrganizerProfile } from '@/pages/student/OrganizerProfile'
import { CertificateDetail } from '@/pages/student/CertificateDetail'
import { PortfolioEditor } from '@/pages/student/PortfolioEditor'
import { TeamChat } from '@/pages/student/teams/TeamChat'
import { TeamFiles } from '@/pages/student/teams/TeamFiles'
import { TeamLayout } from '@/pages/student/teams/TeamLayout'
import { TeamOverview } from '@/pages/student/teams/TeamOverview'
import { TeamTasks } from '@/pages/student/teams/TeamTasks'
import { Teams } from '@/pages/student/teams/Teams'
import { NewProject } from '@/pages/student/projects/NewProject'
import { Results } from '@/pages/student/Results'
import { EvaluatorDashboard } from '@/pages/evaluate/EvaluatorDashboard'
import { ReviewQueue } from '@/pages/evaluate/ReviewQueue'
import { ReviewSubmission } from '@/pages/evaluate/ReviewSubmission'
import { SupportDesk } from '@/pages/support/SupportDesk'
import { CollegeStudents } from '@/pages/college/CollegeStudents'
import { CollegeDepartments } from '@/pages/college/CollegeDepartments'
import { CollegeAchievements } from '@/pages/college/CollegeAchievements'
import { Achievements } from '@/pages/student/Achievements'
import { CollegeReports } from '@/pages/college/CollegeReports'
import { SystemHealth } from '@/pages/admin/SystemHealth'
import { NpsResults } from '@/pages/admin/NpsResults'
import { CollegeSettings } from '@/pages/college/CollegeSettings'
import { Users } from '@/pages/admin/Users'
import { PlatformAnalytics } from '@/pages/admin/PlatformAnalytics'
import { ProfileEdit } from '@/pages/student/ProfileEdit'
import { Quiz } from '@/pages/student/quiz/Quiz'
import { LiveArena, LiveArenaIndex } from '@/pages/student/live/LiveArena'
import { PlatformControls } from '@/pages/admin/PlatformControls'
import { FeatureGate } from '@/features/platform/FeatureGate'
import { CircleView } from '@/pages/student/circles/CircleView'
import { Circles } from '@/pages/student/circles/Circles'
import { ProjectFeedback } from '@/pages/student/projects/ProjectFeedback'
import { ProjectFiles } from '@/pages/student/projects/ProjectFiles'
import { ProjectLayout } from '@/pages/student/projects/ProjectLayout'
import { ProjectOverview } from '@/pages/student/projects/ProjectOverview'
import { ProjectRepository } from '@/pages/student/projects/ProjectRepository'
import { ProjectStudio } from '@/pages/student/projects/ProjectStudio'
import { ProjectSubmission } from '@/pages/student/projects/ProjectSubmission'
import { ProjectVersions } from '@/pages/student/projects/ProjectVersions'
import { PortfolioPage } from '@/pages/student/PortfolioPage'
import { PeopleRedirect, PublicPortfolio } from '@/pages/public/PublicPortfolio'
import { RepresentCollege } from '@/pages/student/RepresentCollege'
import { StudentHome } from '@/pages/student/StudentHome'


export const router = createBrowserRouter([
  {
    element: <HostRules />,
    children: [
  { path: '/', element: <LandingEntry><Landing /></LandingEntry> },
  { path: '/terms', element: <Terms /> },
  { path: '/privacy', element: <Privacy /> },
  { path: '/cookies', element: <Cookies /> },
  { path: '/refunds', element: <Refunds /> },
  { path: '/contact', element: <Contact /> },
  { path: '/trust', element: <Trust /> },
  { path: '/forgot-password', element: <ForgotPassword /> },
  { path: '/staff', element: <StaffSignIn /> },
  {
    element: <RedirectIfSignedIn />,
    children: [
      { path: '/sign-in', element: <SignIn /> },
      { path: '/sign-up', element: <SignUp /> },
    ],
  },
  { element: <RequireOnboarding />, children: [{ path: '/onboarding', element: <Onboarding /> }] },
  {
    element: <BrowseShell />,
    children: [
      { path: '/explore', element: <Explore /> },
      { path: '/explore/search', element: <ExploreSearch /> },
      { path: '/events/:eventId', element: <EventDetail /> },
      { path: '/events/:eventId/results', element: <Results /> },
      { path: '/verify', element: <VerifyCertificate /> },
      { path: '/verify/:code', element: <VerifyCertificate /> },
      { path: '/organizers/:userId', element: <OrganizerProfile /> },
      { path: '/p/:userId', element: <PublicPortfolio /> },
      { path: '/people/:userId', element: <PeopleRedirect /> },
    ],
  },
  {
    element: <RequireRole roles={AREA_ROLES.student} />,
    children: [
      { path: '/events/:eventId/rounds/:roundId/quiz', element: <Quiz /> },
      {
        element: <StudentShell />,
        children: [
          { path: '/home', element: <StudentHome /> },
          { path: '/events/:eventId/workspace', element: <Workspace /> },
          { path: '/events/:eventId/register', element: <RegisterPage /> },
          { path: '/calendar', element: <CalendarPage /> },
          { path: '/evaluate', element: <EvaluatorDashboard /> },
          { path: '/evaluate/:eventId', element: <ReviewQueue /> },
          { path: '/evaluate/:eventId/:submissionId', element: <ReviewSubmission /> },
          { path: '/support', element: <SupportDesk /> },
          { path: '/skills', element: <Navigate to="/profile#skills" replace /> },
          { path: '/achievements', element: <Achievements /> },
          { path: '/live', element: <LiveArenaIndex /> },
          { path: '/live/:eventId', element: <LiveArena /> },
          { path: '/circles', element: <FeatureGate flag="circles"><Circles /></FeatureGate> },
          { path: '/circles/:circleId', element: <FeatureGate flag="circles"><CircleView /></FeatureGate> },
          { path: '/teams', element: <Teams /> },
          { path: '/projects', element: <ProjectStudio /> },
          { path: '/projects/new', element: <NewProject /> },
          {
            path: '/projects/:projectId',
            element: <ProjectLayout />,
            children: [
              { index: true, element: <ProjectOverview /> },
              { path: 'files', element: <ProjectFiles /> },
              { path: 'repository', element: <ProjectRepository /> },
              { path: 'versions', element: <ProjectVersions /> },
              { path: 'submission', element: <ProjectSubmission /> },
              { path: 'feedback', element: <ProjectFeedback /> },
            ],
          },
          {
            path: '/teams/:teamId',
            element: <TeamLayout />,
            children: [
              { index: true, element: <TeamOverview /> },
              { path: 'chat', element: <TeamChat /> },
              { path: 'tasks', element: <TeamTasks /> },
              { path: 'files', element: <TeamFiles /> },
            ],
          },
          { path: '/saved', element: <Saved /> },
          { path: '/compare', element: <Compare /> },
          { path: '/journey', element: <Journey /> },
          { path: '/inbox', element: <Inbox /> },
          { path: '/settings/notifications', element: <NotificationSettings /> },
          { path: '/settings/privacy', element: <PrivacySettings /> },
          { path: '/certificates', element: <Certificates /> },
          { path: '/certificates/:code', element: <CertificateDetail /> },
          { path: '/profile', element: <MyProfile /> },
          { path: '/profile/edit', element: <ProfileEdit /> },
          { path: '/settings/account', element: <ProfilePage /> },
          { path: '/people', element: <People /> },
          { path: '/portfolio', element: <PortfolioPage /> },
          { path: '/portfolio/edit', element: <PortfolioEditor /> },
          { path: '/become-organizer', element: <BecomeOrganizer /> },
          { path: '/represent-college', element: <RepresentCollege /> },
        ],
      },
    ],
  },
  {
    element: <RequireRole roles={AREA_ROLES.organizer} />,
    children: [
      {
        element: <OrganizerShell />,
        children: [
          { path: '/organizer', element: <OrganizerOverview /> },
          { path: '/organizer/events/new', element: <EventWizard /> },
          { path: '/organizer/events/:eventId', element: <CommandCenter /> },
          { path: '/organizer/events/:eventId/edit', element: <EventWizard /> },
          { path: '/organizer/events/:eventId/report', element: <ImpactReport /> },
          { path: '/organizer/events/:eventId/check-in', element: <CheckInScanner /> },
        ],
      },
    ],
  },
  {
    element: <RequireRole roles={AREA_ROLES.college} />,
    children: [
      {
        element: <CollegeAdminShell />,
        children: [
          { path: '/college', element: <CollegeDashboard /> },
          { path: '/college/requests', element: <OrganizerRequests /> },
          { path: '/college/organizers', element: <CollegeOrganizers /> },
          { path: '/college/events', element: <CollegeEvents /> },
          { path: '/college/students', element: <CollegeStudents /> },
          { path: '/college/departments', element: <CollegeDepartments /> },
          { path: '/college/achievements', element: <CollegeAchievements /> },
          { path: '/college/reports', element: <CollegeReports /> },
          { path: '/college/settings', element: <CollegeSettings /> },
          { path: '/college/support', element: <SupportDesk /> },
        ],
      },
    ],
  },
  {
    element: <RequireRole roles={AREA_ROLES.admin} />,
    children: [
      {
        element: <SuperAdminShell />,
        children: [
          { path: '/admin', element: <AdminDashboard /> },
          { path: '/admin/college-requests', element: <CollegeRequests /> },
          { path: '/admin/colleges', element: <Colleges /> },
          { path: '/admin/moderation', element: <Moderation /> },
          { path: '/admin/audit-log', element: <AuditLog /> },
          { path: '/admin/users', element: <Users /> },
          { path: '/admin/health', element: <SystemHealth /> },
          { path: '/admin/feedback', element: <NpsResults /> },
          { path: '/admin/platform', element: <PlatformControls /> },
          { path: '/admin/analytics', element: <PlatformAnalytics /> },
          { path: '/admin/support', element: <SupportDesk /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFound /> },
    ],
  },
])
