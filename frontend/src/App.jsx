import React, { useEffect } from 'react';
import { initNative } from './native/native';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import AppLayout from './layouts/AppLayout';
import Home from './pages/Home';
import Explore from './pages/Explore';
import Profile from './pages/Profile';
import Onboarding from './pages/Onboarding';
import Login from './pages/Login';
import Signup from './pages/Signup';
import ForgotPassword from './pages/ForgotPassword';
import MyEvents from './pages/MyEvents';
import MyRegistrations from './pages/MyRegistrations';
import Organizer from './pages/Organizer';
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
import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsOfService from './pages/TermsOfService';
import BecomeOrganizer from './pages/BecomeOrganizer';
import OrganizerOverview from './pages/OrganizerOverview';
import OrganizerEventCenter from './pages/OrganizerEventCenter';
import AdminShell from './layouts/AdminShell';
import { RequestsQueue, CollegeDashboard, OrganizerDirectory, EventMonitor, SuperDashboard, AllColleges, Moderation, AuditLog } from './pages/admin/AdminPages';
import { LayoutDashboard, Inbox, Users, Building2, Flag, ScrollText } from 'lucide-react';
import { Toaster } from 'react-hot-toast';

import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import ErrorBoundary from './components/ErrorBoundary';
import { ProtectedRoute, GuestRoute } from './components/ProtectedRoute';
import './index.css';

const COLLEGE_NAV = [
  { to: '/college-admin', end: true, label: 'Dashboard', icon: <LayoutDashboard size={16} /> },
  { to: '/college-admin/requests', label: 'Organizer requests', icon: <Inbox size={16} /> },
  { to: '/college-admin/organizers', label: 'Organizer directory', icon: <Users size={16} /> },
];
const SUPER_NAV = [
  { to: '/super-admin', end: true, label: 'Dashboard', icon: <LayoutDashboard size={16} /> },
  { to: '/super-admin/requests', label: 'College admin requests', icon: <Inbox size={16} /> },
  { to: '/super-admin/colleges', label: 'All colleges', icon: <Building2 size={16} /> },
  { to: '/super-admin/moderation', label: 'Moderation', icon: <Flag size={16} /> },
  { to: '/super-admin/audit', label: 'Audit log', icon: <ScrollText size={16} /> },
];

/** Client-side guard; real enforcement must live in Firestore rules / custom claims. */
function RoleGate({ role, children }) {
  const { userProfile } = useAuth();
  return userProfile?.role === role ? children : <Navigate to="/" replace />;
}

function NativeInit() {
  const navigate = useNavigate();
  useEffect(() => { initNative(navigate); }, [navigate]);
  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Toaster position="top-right" />
            <NativeInit />
            <AppLayout>
            <Routes>
              {/* ── Public / Guest-only routes ── */}
              <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
              <Route path="/signup" element={<GuestRoute><Signup /></GuestRoute>} />
              <Route path="/forgot-password" element={<GuestRoute><ForgotPassword /></GuestRoute>} />


              {/* ── Onboarding: auth required, skips onboarding guard ── */}
              <Route path="/onboarding" element={
                <ProtectedRoute requireOnboarding={false}>
                  <Onboarding />
                </ProtectedRoute>
              } />

              {/* ── Protected routes: auth + onboarding required ── */}
              <Route path="/" element={<ProtectedRoute><Home /></ProtectedRoute>} />
              <Route path="/explore" element={<ProtectedRoute><Explore /></ProtectedRoute>} />
              <Route path="/event/:id" element={<ProtectedRoute><EventDetails /></ProtectedRoute>} />
              <Route path="/event/:id/timeline" element={<ProtectedRoute><EventTimeline /></ProtectedRoute>} />
              <Route path="/team" element={<ProtectedRoute><TeamWorkspace /></ProtectedRoute>} />
              <Route path="/my-events" element={<ProtectedRoute><MyEvents /></ProtectedRoute>} />
              <Route path="/my-registrations" element={<ProtectedRoute><MyRegistrations /></ProtectedRoute>} />
              <Route path="/become-organizer" element={<ProtectedRoute><BecomeOrganizer /></ProtectedRoute>} />
              <Route path="/organizer" element={<ProtectedRoute><OrganizerOverview /></ProtectedRoute>} />
              <Route path="/organizer/events/:id" element={<ProtectedRoute><OrganizerEventCenter /></ProtectedRoute>} />
              <Route path="/organizer/review" element={<ProtectedRoute><Organizer /></ProtectedRoute>} />

              {/* ── College Admin shell ── */}
              <Route path="/college-admin" element={<ProtectedRoute><RoleGate role="college_admin"><AdminShell title="College Admin" accent="#0EA5E9" items={COLLEGE_NAV} /></RoleGate></ProtectedRoute>}>
                <Route index element={<CollegeDashboard />} />
                <Route path="requests" element={<RequestsQueue scope="college" />} />
                <Route path="organizers" element={<OrganizerDirectory />} />
                <Route path="events/:id" element={<EventMonitor />} />
              </Route>

              {/* ── Super Admin shell ── */}
              <Route path="/super-admin" element={<ProtectedRoute><RoleGate role="super_admin"><AdminShell dark title="Super Admin" accent="#EF4444" items={SUPER_NAV} /></RoleGate></ProtectedRoute>}>
                <Route index element={<SuperDashboard />} />
                <Route path="requests" element={<RequestsQueue scope="super" />} />
                <Route path="colleges" element={<AllColleges />} />
                <Route path="moderation" element={<Moderation />} />
                <Route path="audit" element={<AuditLog />} />
                <Route path="events/:id" element={<EventMonitor />} />
              </Route>
              <Route path="/organizer/create" element={<ProtectedRoute><CreateEvent /></ProtectedRoute>} />
              <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
              <Route path="/support" element={<ProtectedRoute><Support /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
              <Route path="/certificates" element={<ProtectedRoute><Certificates /></ProtectedRoute>} />
              <Route path="/portfolio" element={<ProtectedRoute><Portfolio /></ProtectedRoute>} />
              <Route path="/u/:username" element={<ProtectedRoute><Portfolio /></ProtectedRoute>} />
              <Route path="/saved-events" element={<ProtectedRoute><SavedEvents /></ProtectedRoute>} />

              {/* ── Certificate verification: public ── */}
              <Route path="/verify/:id" element={<CertificateVerify />} />

              {/* ── Legal / Information: public ── */}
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
