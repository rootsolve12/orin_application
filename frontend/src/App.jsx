import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from './layouts/AppLayout';
import Home from './pages/Home';
import Landing from './pages/Landing';
import CompareEvents from './pages/CompareEvents';
import Explore from './pages/Explore';
import Profile from './pages/Profile';
import Onboarding from './pages/Onboarding';
import Login from './pages/Login';
import AuthorityLogin from './pages/AuthorityLogin';
import Signup from './pages/Signup';
import ForgotPassword from './pages/ForgotPassword';
import MyEvents from './pages/MyEvents';
import MyRegistrations from './pages/MyRegistrations';
import MyRounds from './pages/MyRounds';
import Organizer from './pages/Organizer';
import OrganizerEventCommandCenter from './pages/OrganizerEventCommandCenter';
import Evaluator from './pages/Evaluator';
import Governance from './pages/Governance';
import OrganizerApplication from './pages/OrganizerApplication';
import CollegeAdminApplication from './pages/CollegeAdminApplication';
import CreateEvent from './pages/CreateEvent';
import EventDetails from './pages/EventDetails';
import EventTimeline from './pages/EventTimeline';
import TeamWorkspace from './pages/TeamWorkspace';
import Support from './pages/Support';
import CertificateVerify from './pages/CertificateVerify';
import Settings from './pages/Settings';
import Certificates from './pages/Certificates';
import Portfolio from './pages/Portfolio';
import SavedEvents from './pages/SavedEvents';
import AccountDeletion from './pages/AccountDeletion';
import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsOfService from './pages/TermsOfService';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import ErrorBoundary from './components/ErrorBoundary';
import { ProtectedRoute, GuestRoute } from './components/ProtectedRoute';
import './index.css';

function HomeRoute() {
  const { currentUser } = useAuth();
  return currentUser ? <ProtectedRoute><Home /></ProtectedRoute> : <Landing />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppLayout>
            <Routes>
              {/* ── Public / Guest-only student auth routes ── */}
              <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
              <Route path="/signup" element={<GuestRoute><Signup /></GuestRoute>} />
              <Route path="/forgot-password" element={<GuestRoute><ForgotPassword /></GuestRoute>} />

              {/* ── Dedicated Authority & Admin Login Portals (separate from Student login) ── */}
              <Route path="/authority/login" element={<AuthorityLogin defaultTier="organizer" />} />
              <Route path="/organizer/login" element={<AuthorityLogin defaultTier="organizer" />} />
              <Route path="/evaluator/login" element={<AuthorityLogin defaultTier="evaluator" />} />
              <Route path="/college-admin/login" element={<AuthorityLogin defaultTier="institution" />} />
              <Route path="/institution/login" element={<AuthorityLogin defaultTier="institution" />} />
              <Route path="/admin/login" element={<AuthorityLogin defaultTier="admin" />} />
              <Route path="/governance/login" element={<AuthorityLogin defaultTier="admin" />} />


              {/* ── Onboarding: auth required, skips onboarding guard ── */}
              <Route path="/onboarding" element={
                <ProtectedRoute requireOnboarding={false}>
                  <Onboarding />
                </ProtectedRoute>
              } />

              {/* ── Protected routes: auth + onboarding required ── */}
              <Route path="/" element={<HomeRoute />} />
              <Route path="/explore/compare" element={<ProtectedRoute><CompareEvents /></ProtectedRoute>} />
              <Route path="/explore" element={<ProtectedRoute><Explore /></ProtectedRoute>} />
              <Route path="/event/:id" element={<ProtectedRoute><EventDetails /></ProtectedRoute>} />
              <Route path="/events/:id" element={<ProtectedRoute><EventDetails /></ProtectedRoute>} />
              <Route path="/event/:id/timeline" element={<ProtectedRoute><EventTimeline /></ProtectedRoute>} />
              <Route path="/team" element={<ProtectedRoute><TeamWorkspace /></ProtectedRoute>} />
              <Route path="/my-events" element={<ProtectedRoute><MyEvents /></ProtectedRoute>} />
              <Route path="/my-rounds" element={<ProtectedRoute><MyRounds /></ProtectedRoute>} />
              <Route path="/my-registrations" element={<ProtectedRoute><MyRegistrations /></ProtectedRoute>} />
              <Route path="/organizer" element={<ProtectedRoute requireOrganizer><Organizer /></ProtectedRoute>} />
              <Route path="/organizer/apply" element={<ProtectedRoute><OrganizerApplication /></ProtectedRoute>} />
              <Route path="/college-admin/apply" element={<ProtectedRoute><CollegeAdminApplication /></ProtectedRoute>} />
              <Route path="/organizer/create" element={<ProtectedRoute requireOrganizer><CreateEvent /></ProtectedRoute>} />
              <Route path="/organizer/events/:id" element={<ProtectedRoute requireOrganizer><OrganizerEventCommandCenter /></ProtectedRoute>} />
              <Route path="/organizer/events/:id/edit" element={<ProtectedRoute requireOrganizer><CreateEvent /></ProtectedRoute>} />
              <Route path="/governance" element={<ProtectedRoute requireGovernance><Governance /></ProtectedRoute>} />
              <Route path="/evaluator" element={<ProtectedRoute loginPath="/evaluator/login"><Evaluator /></ProtectedRoute>} />
              <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
              <Route path="/support" element={<ProtectedRoute><Support /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
              <Route path="/certificates" element={<ProtectedRoute><Certificates /></ProtectedRoute>} />
              <Route path="/portfolio" element={<ProtectedRoute><Portfolio /></ProtectedRoute>} />
              <Route path="/u/:username" element={<Portfolio />} />
              <Route path="/saved-events" element={<ProtectedRoute><SavedEvents /></ProtectedRoute>} />

              {/* ── Certificate verification: public ── */}
              <Route path="/verify/:id" element={<CertificateVerify />} />

              {/* ── Legal / Information: public ── */}
              <Route path="/account-deletion" element={<AccountDeletion />} />
              <Route path="/privacy-policy" element={<PrivacyPolicy />} />
              <Route path="/terms-of-service" element={<TermsOfService />} />

              {/* ── Fallback ── */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppLayout>
        </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
