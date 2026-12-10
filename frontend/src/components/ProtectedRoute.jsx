import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

/**
 * Protects a route so only authenticated users can access it.
 * If user hasn't completed onboarding, redirect to /onboarding.
 * 
 * IMPORTANT: We must wait for `loading` to be false before making any
 * redirect decisions. While Firebase resolves auth state, currentUser is
 * null even for signed-in users — causing a false redirect to /login.
 */
export function ProtectedRoute({ children, requireOnboarding = true, requireOrganizer = false, requireGovernance = false, loginPath = null }) {
  const { currentUser, onboardingComplete, loading, isOrganizer, isGovernance } = useAuth();

  // Still resolving Firebase auth — don't redirect yet
  if (loading) return null;

  if (!currentUser) {
    if (loginPath) return <Navigate to={loginPath} replace />;
    if (requireGovernance) return <Navigate to="/authority/login" replace />;
    if (requireOrganizer) return <Navigate to="/organizer/login" replace />;
    return <Navigate to="/login" replace />;
  }

  if (requireOnboarding && !onboardingComplete) {
    return <Navigate to="/onboarding" replace />;
  }

  if (requireGovernance && !isGovernance) return <Navigate to="/" replace />;

  if (requireOrganizer && !isOrganizer) {
    return <Navigate to={isGovernance ? '/governance' : '/organizer/apply'} replace />;
  }

  return children;
}

/**
 * Redirects authenticated users away from student auth pages (login/signup).
 * Authority users are sent straight to their respective consoles.
 */
export function GuestRoute({ children }) {
  const { currentUser, onboardingComplete, loading, isOrganizer, isEvaluator, isGovernance } = useAuth();

  // Still resolving Firebase auth — don't redirect yet
  if (loading) return null;

  if (currentUser) {
    if (isGovernance) return <Navigate to="/governance" replace />;
    if (isOrganizer) return <Navigate to="/organizer" replace />;
    if (isEvaluator) return <Navigate to="/evaluator" replace />;
    return <Navigate to={onboardingComplete ? '/' : '/onboarding'} replace />;
  }

  return children;
}

