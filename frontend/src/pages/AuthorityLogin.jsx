import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Shield, Briefcase, Building2, Lock, Mail, Eye, EyeOff, ArrowRight, AlertTriangle, ArrowLeft, Award } from 'lucide-react';
import { loginWithEmail, loginWithGoogle, logout } from '../firebase/auth';
import { useAuth } from '../contexts/AuthContext';

const GOOGLE_SVG = (
  <svg viewBox="0 0 24 24" width="18" height="18" xmlns="http://www.w3.org/2000/svg">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
  </svg>
);

const PORTAL_TIERS = {
  organizer: {
    id: 'organizer',
    path: '/organizer/login',
    label: 'Organizer',
    badge: 'EVENT ORGANIZER PORTAL',
    title: 'Organizer Operations Console',
    subtitle: 'Sign in to publish events, configure rounds, review applicants, and issue verified credentials.',
    accent: '#6366F1',
    accentBg: 'linear-gradient(145deg, #1E1B4B 0%, #312E81 55%, #4338CA 100%)',
    chipBg: 'rgba(99, 102, 241, 0.14)',
    icon: Briefcase,
    demoRole: 'organizer',
    demoLabel: 'Launch Organizer Demo',
    destination: '/organizer',
    allowedRoles: ['organizer', 'institution', 'admin'],
    highlights: [
      'Publish multi-round competitions, hackathons, and workshops',
      'Review registrations, manage waitlists, and assign evaluator panels',
      'Issue tamper-evident participant & winner certificates',
    ],
    applyPath: '/organizer/apply',
    applyLabel: 'Request Organizer Access',
  },
  evaluator: {
    id: 'evaluator',
    path: '/evaluator/login',
    label: 'Evaluator',
    badge: 'JUDGE & EVALUATOR STUDIO',
    title: 'Evaluation & Judging Studio',
    subtitle: 'Access assigned project deliverables, score 60-point rubrics, shortlist teams, and flag conflicts.',
    accent: '#9333EA',
    accentBg: 'linear-gradient(145deg, #2E1065 0%, #581C87 55%, #7E22CE 100%)',
    chipBg: 'rgba(147, 51, 234, 0.14)',
    icon: Award,
    demoRole: 'evaluator',
    demoLabel: 'Launch Evaluator Demo',
    destination: '/evaluator',
    allowedRoles: ['evaluator', 'organizer', 'institution', 'admin'],
    highlights: [
      'Blind 6-axis rubric grading (Innovation, Depth, Solving, Feasibility, Impact, Pitch)',
      'Download locked project decks & open verified demo repositories',
      'Flag conflicts of interest and recommend top entries for finals',
    ],
    applyPath: null,
    applyLabel: null,
  },
  institution: {
    id: 'institution',
    path: '/college-admin/login',
    label: 'College Admin',
    badge: 'INSTITUTION AUTHORITY',
    title: 'Campus Governance Console',
    subtitle: 'Manage verified campus organizers, audit student events, and enforce institutional compliance.',
    accent: '#0F766E',
    accentBg: 'linear-gradient(145deg, #042F2E 0%, #115E59 55%, #0F766E 100%)',
    chipBg: 'rgba(15, 118, 110, 0.14)',
    icon: Building2,
    demoRole: 'institution',
    demoLabel: 'Launch College Admin Demo',
    destination: '/governance',
    allowedRoles: ['institution', 'admin'],
    highlights: [
      'Approve or revoke campus organizer privileges for your institution',
      'Monitor active campus events, capacities, and audit logs',
      'Coordinate verified institutional branding across student events',
    ],
    applyPath: '/college-admin/apply',
    applyLabel: 'Apply as College Admin',
  },
  admin: {
    id: 'admin',
    path: '/admin/login',
    label: 'Super Admin',
    badge: 'ROOT PLATFORM GOVERNANCE',
    title: 'ORIN Root Control Panel',
    subtitle: 'Platform-wide governance for institution verification, flagged moderation, and system audit trails.',
    accent: '#0284C7',
    accentBg: 'linear-gradient(145deg, #020617 0%, #0F172A 55%, #0C4A6E 100%)',
    chipBg: 'rgba(14, 165, 233, 0.16)',
    icon: Shield,
    demoRole: 'admin',
    demoLabel: 'Launch Super Admin Demo',
    destination: '/governance',
    allowedRoles: ['admin'],
    highlights: [
      'Verify and onboard new institutions & College Admins across ORIN',
      'Moderate flagged events, resolve escalations, and inspect audit trails',
      'Manage global platform health, roles, and security controls',
    ],
    applyPath: null,
    applyLabel: null,
  },
};

function resolveDestinationForRole(userRole) {
  if (userRole === 'admin' || userRole === 'institution') return '/governance';
  if (userRole === 'organizer') return '/organizer';
  if (userRole === 'evaluator') return '/evaluator';
  return '/';
}

export default function AuthorityLogin({ defaultTier = 'organizer' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, role, loading: authLoading, startDemo, isDemoMode } = useAuth();

  const [hubTier, setHubTier] = useState(defaultTier);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isUnifiedHub = location.pathname === '/authority/login';
  const activeTier = isUnifiedHub ? hubTier : defaultTier;
  const tier = PORTAL_TIERS[activeTier] || PORTAL_TIERS.organizer;
  const TierIcon = tier.icon;

  // If already signed in with a valid authority role for this portal (or demo mode), route directly there.
  useEffect(() => {
    if (authLoading || !currentUser || submitting) return;
    if (tier.allowedRoles.includes(role)) {
      navigate(resolveDestinationForRole(role), { replace: true });
    }
  }, [authLoading, currentUser, role, tier.allowedRoles, navigate, submitting]);

  const verifyAuthorityClaims = async (user) => {
    const { claims } = await user.getIdTokenResult(true);
    const normalizedClaim = claims.role === 'super_admin' ? 'admin' : claims.role;
    const resolvedRole = normalizedClaim === 'organizer' && claims.email_verified !== true
      ? 'participant'
      : (normalizedClaim ?? 'participant');

    if (!tier.allowedRoles.includes(resolvedRole)) {
      await logout();
      const roleName = resolvedRole === 'participant' ? 'Student / Participant' : resolvedRole;
      throw new Error(
        `Access denied: your account holds the "${roleName}" role, which cannot access the ${tier.label} portal. Use the Student Sign In (/login) or request elevated access.`
      );
    }

    navigate(resolveDestinationForRole(resolvedRole), { replace: true });
  };

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await loginWithEmail(email, password);
      await verifyAuthorityClaims(user);
    } catch (err) {
      const msg = err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential'
        ? 'Invalid authority credentials. Please verify your email and password.'
        : err.message;
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSubmit = async () => {
    setError('');
    setSubmitting(true);
    try {
      const user = await loginWithGoogle();
      await verifyAuthorityClaims(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchTier = (nextTierKey) => {
    setError('');
    if (isUnifiedHub) {
      setHubTier(nextTierKey);
      return;
    }
    const nextPath = PORTAL_TIERS[nextTierKey]?.path;
    if (nextPath) navigate(nextPath);
  };

  const handleDemoLaunch = () => {
    startDemo(tier.demoRole);
    navigate(tier.destination, { replace: true });
  };

  const signedInWithoutAuthority = !authLoading && currentUser && !tier.allowedRoles.includes(role);

  return (
    <div style={{
      minHeight: '100vh',
      background: '#0B1120',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px 16px',
    }}>
      <div style={{
        width: '100%',
        maxWidth: '1040px',
        borderRadius: '24px',
        overflow: 'hidden',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        background: '#FFFFFF',
        boxShadow: '0 28px 70px rgba(0, 0, 0, 0.45)',
      }}>
        {/* Left Authority Identity Panel */}
        <div style={{
          background: tier.accentBg,
          color: 'white',
          padding: '40px 36px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '32px',
          position: 'relative',
          overflow: 'hidden',
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '28px', gap: '12px', flexWrap: 'wrap' }}>
              <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', textDecoration: 'none', color: 'white' }}>
                <img src="/master_icon.png" alt="Orin Logo" style={{ width: 36, height: 36, borderRadius: 10 }} />
                <span style={{ fontSize: '20px', fontWeight: 800, letterSpacing: '-0.4px' }}>ORIN Authority</span>
              </Link>
              <span style={{
                fontSize: '10px', fontWeight: 800, letterSpacing: '0.8px',
                padding: '5px 10px', borderRadius: '999px',
                background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.24)',
              }}>
                {tier.badge}
              </span>
            </div>

            <div style={{
              width: 52, height: 52, borderRadius: 14,
              background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '18px',
            }}>
              <TierIcon size={26} color="white" />
            </div>

            <h1 style={{ fontSize: '28px', fontWeight: 800, lineHeight: 1.2, margin: '0 0 12px', color: 'white' }}>
              {tier.title}
            </h1>
            <p style={{ fontSize: '14px', lineHeight: 1.6, color: 'rgba(255,255,255,0.82)', margin: 0 }}>
              {tier.subtitle}
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {tier.highlights.map((item, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                <div style={{
                  width: 22, height: 22, borderRadius: '999px', flexShrink: 0,
                  background: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '12px', fontWeight: 800, marginTop: '1px',
                }}>
                  {idx + 1}
                </div>
                <span style={{ fontSize: '13px', lineHeight: 1.45, color: 'rgba(255,255,255,0.9)' }}>{item}</span>
              </div>
            ))}
          </div>

          <div style={{ paddingTop: '18px', borderTop: '1px solid rgba(255,255,255,0.16)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <Link to="/login" style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              color: 'rgba(255,255,255,0.9)', fontSize: '13px', fontWeight: 700, textDecoration: 'none',
            }}>
              <ArrowLeft size={15} /> Student Sign In (/login)
            </Link>
            <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.65)' }}>Role-verified access</span>
          </div>
        </div>

        {/* Right Sign-In & Role Switcher Panel */}
        <div style={{ padding: '40px 36px', display: 'flex', flexDirection: 'column', justifyContent: 'center', background: '#FFFFFF' }}>
          {/* Authority Tier Tabs */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: '8px' }}>
              Select Authority Portal
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px', background: '#F1F5F9', padding: '5px', borderRadius: '12px' }}>
              {Object.values(PORTAL_TIERS).map((item) => {
                const selected = item.id === activeTier;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSwitchTier(item.id)}
                    style={{
                      padding: '9px 8px',
                      borderRadius: '9px',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '12px',
                      fontWeight: 700,
                      background: selected ? '#FFFFFF' : 'transparent',
                      color: selected ? item.accent : '#475569',
                      boxShadow: selected ? '0 2px 8px rgba(15, 23, 42, 0.08)' : 'none',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ marginBottom: '22px' }}>
            <h2 style={{ fontSize: '24px', fontWeight: 800, color: '#0F172A', margin: '0 0 6px' }}>
              {tier.label} Sign In
            </h2>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748B' }}>
              Dedicated gateway path: <code style={{ background: '#F1F5F9', padding: '2px 6px', borderRadius: '6px', color: '#0F172A' }}>{tier.path}</code>
            </p>
          </div>

          {signedInWithoutAuthority && (
            <div style={{
              padding: '14px 16px',
              background: '#FFF7ED',
              border: '1px solid #FDBA74',
              borderRadius: '12px',
              marginBottom: '20px',
              color: '#9A3412',
              fontSize: '13px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, marginBottom: '6px' }}>
                <AlertTriangle size={16} /> Currently signed in as {role === 'participant' ? 'Student' : role} ({currentUser.email})
              </div>
              <p style={{ margin: '0 0 12px', lineHeight: 1.45 }}>
                Your active session does not have <strong>{tier.label}</strong> privileges. Sign out to log in with an authorized account, or return to your workspace.
              </p>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={async () => {
                    if (isDemoMode) startDemo(tier.demoRole);
                    else await logout();
                  }}
                  style={{
                    padding: '7px 12px', borderRadius: '8px', border: 'none', cursor: 'pointer',
                    background: '#9A3412', color: 'white', fontSize: '12px', fontWeight: 700,
                  }}
                >
                  {isDemoMode ? `Switch Demo to ${tier.label}` : 'Sign out & switch account'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate(resolveDestinationForRole(role))}
                  style={{
                    padding: '7px 12px', borderRadius: '8px', border: '1px solid #FDBA74',
                    background: 'white', color: '#9A3412', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                  }}
                >
                  Return to workspace
                </button>
              </div>
            </div>
          )}

          {error && (
            <div role="alert" style={{
              padding: '12px 14px',
              background: '#FEF2F2',
              border: '1px solid #FCA5A5',
              color: '#B91C1C',
              borderRadius: '10px',
              marginBottom: '18px',
              fontSize: '13px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
            }}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSubmit}
            disabled={submitting}
            style={{
              width: '100%', padding: '12px', background: '#FFFFFF', border: '1.5px solid #E2E8F0',
              borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center',
              gap: '10px', cursor: submitting ? 'not-allowed' : 'pointer', fontWeight: 700, fontSize: '14px',
              color: '#0F172A', marginBottom: '18px',
            }}
          >
            {GOOGLE_SVG} Continue with Institutional Google Account
          </button>

          <div style={{ display: 'flex', alignItems: 'center', marginBottom: '18px' }}>
            <div style={{ flex: 1, height: '1px', background: '#E2E8F0' }} />
            <span style={{ padding: '0 12px', fontSize: '11px', color: '#94A3B8', fontWeight: 700, letterSpacing: '0.8px' }}>OR AUTHORITY EMAIL</span>
            <div style={{ flex: 1, height: '1px', background: '#E2E8F0' }} />
          </div>

          <form onSubmit={handleEmailSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                Authority Email Address
              </label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} color="#94A3B8" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={activeTier === 'admin' ? 'root@orin.edu' : activeTier === 'institution' ? 'dean@college.edu' : activeTier === 'evaluator' ? 'judge@college.edu' : 'organizer@college.edu'}
                  style={{
                    width: '100%', padding: '12px 14px 12px 42px', borderRadius: '10px',
                    border: '1.5px solid #E2E8F0', background: '#F8FAFC', fontSize: '14px',
                    color: '#0F172A', outline: 'none', boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>Password</label>
                <Link to="/forgot-password" style={{ fontSize: '12px', color: tier.accent, fontWeight: 600, textDecoration: 'none' }}>
                  Reset password
                </Link>
              </div>
              <div style={{ position: 'relative' }}>
                <Lock size={16} color="#94A3B8" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{
                    width: '100%', padding: '12px 42px 12px 42px', borderRadius: '10px',
                    border: '1.5px solid #E2E8F0', background: '#F8FAFC', fontSize: '14px',
                    color: '#0F172A', outline: 'none', boxSizing: 'border-box',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Toggle password visibility"
                  style={{
                    position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer', color: '#64748B', display: 'flex',
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '13px', borderRadius: '12px', border: 'none',
                background: tier.accent, color: 'white', fontWeight: 700, fontSize: '14px',
                cursor: submitting ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                opacity: submitting ? 0.7 : 1,
              }}
            >
              {submitting ? 'Verifying Authority...' : `Sign in as ${tier.label}`}
              {!submitting && <ArrowRight size={16} />}
            </button>
          </form>

          <button
            type="button"
            onClick={handleDemoLaunch}
            style={{
              width: '100%', padding: '11px', marginTop: '12px', borderRadius: '12px',
              border: `1.5px solid ${tier.accent}`, background: tier.chipBg, color: tier.accent,
              fontWeight: 700, fontSize: '13px', cursor: 'pointer',
            }}
          >
            {tier.demoLabel}
          </button>

          <div style={{
            marginTop: '22px', paddingTop: '16px', borderTop: '1px solid #E2E8F0',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px',
            fontSize: '12px', color: '#64748B',
          }}>
            {tier.applyPath ? (
              <span>
                Need access?{' '}
                <Link to={tier.applyPath} style={{ color: tier.accent, fontWeight: 700, textDecoration: 'none' }}>
                  {tier.applyLabel}
                </Link>
              </span>
            ) : (
              <span>Root access provisioned by platform operations.</span>
            )}
            <Link to="/authority/login" style={{ color: '#475569', fontWeight: 600, textDecoration: 'none' }}>
              All Authority Paths
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
