import { createContext, useContext, useState, useEffect } from 'react';
import { ensureUserProfile, onAuthChange } from '../firebase/auth';
import { getUserProfile, updateUserProfile } from '../firebase/firestore';
import {
  getDemoAuthUser, getDemoRole, setDemoRole as persistDemoRole,
  exitDemoMode as clearDemoRole, resetDemoState, demoApi
} from '../demo/demoStore';

const defaultContextValue = {
  currentUser: null,
  userProfile: null,
  role: 'participant',
  verifiedInstitution: null,
  collegeId: null,
  loading: true,
  isDemoMode: false,
  refreshProfile: () => Promise.resolve(),
  startDemo: () => {},
  switchDemoRole: () => {},
  exitDemo: () => {},
  resetDemo: () => {},
  isOrganizer: false,
  isEvaluator: false,
  isCollegeAdmin: false,
  isSuperAdmin: false,
  isGovernance: false,
  isParticipant: true,
  onboardingComplete: false,
};

const AuthContext = createContext(defaultContextValue);

// eslint-disable-next-line react-refresh/only-export-components -- the hook reads the paired provider context
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  return ctx ?? defaultContextValue;
};

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [role, setRole] = useState('participant');
  const [verifiedInstitution, setVerifiedInstitution] = useState(null);
  const [collegeId, setCollegeId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [demoRole, setDemoRoleState] = useState(() => getDemoRole());
  const [demoRevision, setDemoRevision] = useState(0);

  useEffect(() => {
    const syncDemo = () => {
      setDemoRoleState(getDemoRole());
      setDemoRevision((v) => v + 1);
    };
    window.addEventListener('orin-demo-change', syncDemo);
    return () => window.removeEventListener('orin-demo-change', syncDemo);
  }, []);

  useEffect(() => {
    if (demoRole) return undefined;

    let version = 0;
    const unsubscribe = onAuthChange(async (user) => {
      const request = ++version;
      setLoading(true);
      if (user) {
        try {
          setCurrentUser(user);
          const { claims } = await user.getIdTokenResult();
          if (request !== version) return;
          const rawRole = claims.role === 'super_admin' ? 'admin' : claims.role;
          setRole(rawRole === 'organizer' && claims.email_verified !== true
            ? 'participant'
            : rawRole ?? 'participant');
          setVerifiedInstitution(typeof claims.verifiedInstitution === 'string' ? claims.verifiedInstitution : null);
          setCollegeId(typeof claims.collegeId === 'string' ? claims.collegeId : null);
          await ensureUserProfile(user);
          const profile = await getUserProfile(user.uid);
          if (request !== version) return;
          setUserProfile(profile);
          if (profile) {
            const todayStr = new Date().toLocaleDateString('en-CA');
            if (profile.lastLoginDate !== todayStr) {
              const yesterday = new Date();
              yesterday.setDate(yesterday.getDate() - 1);
              const yesterdayStr = yesterday.toLocaleDateString('en-CA');

              let newStreak = 1;
              if (profile.lastLoginDate === yesterdayStr) {
                newStreak = (profile.loginStreak || 0) + 1;
              }

              await updateUserProfile(user.uid, {
                loginStreak: newStreak,
                lastLoginDate: todayStr
              });
              if (request !== version) return;
              setUserProfile((prev) => (prev ? { ...prev, loginStreak: newStreak, lastLoginDate: todayStr } : null));
            }
          }
        } catch (error) {
          console.error('Error fetching user profile:', error);
        }
      } else {
        setRole('participant');
        setVerifiedInstitution(null);
        setCollegeId(null);
        setUserProfile(null);
        setCurrentUser(null);
      }
      if (request === version) setLoading(false);
    });

    return () => { version++; unsubscribe(); };
  }, [demoRole]);

  const refreshProfile = async () => {
    if (demoRole) {
      setDemoRevision((v) => v + 1);
      return;
    }
    if (currentUser) {
      try {
        const profile = await getUserProfile(currentUser.uid);
        setUserProfile(profile);
      } catch (err) {
        console.error('Error refreshing profile:', err);
      }
    }
  };

  const startDemo = (nextRole = 'participant') => {
    persistDemoRole(nextRole);
  };

  const exitDemo = () => {
    clearDemoRole();
  };

  const resetDemo = () => {
    resetDemoState();
  };

  const demoUser = demoRole ? getDemoAuthUser() : null;
  const effectiveUser = demoUser ?? currentUser;
  const effectiveRole = demoUser ? demoUser.role : role;
  const effectiveProfile = demoUser ? demoApi.getUserProfile(demoUser.uid) : userProfile;
  const effectiveInstitution = demoUser ? (demoUser.verifiedInstitution ?? null) : verifiedInstitution;
  const effectiveCollegeId = demoUser ? (demoUser.collegeId ?? null) : collegeId;
  const effectiveLoading = demoUser ? false : loading;

  const value = {
    currentUser: effectiveUser,
    userProfile: effectiveProfile,
    role: effectiveRole,
    verifiedInstitution: effectiveInstitution,
    collegeId: effectiveCollegeId,
    loading: effectiveLoading,
    isDemoMode: Boolean(demoUser),
    demoRevision,
    refreshProfile,
    startDemo,
    switchDemoRole: startDemo,
    exitDemo,
    resetDemo,
    isOrganizer: effectiveRole === 'organizer',
    isEvaluator: effectiveRole === 'evaluator',
    isCollegeAdmin: effectiveRole === 'institution',
    isSuperAdmin: effectiveRole === 'admin',
    isGovernance: ['admin', 'institution'].includes(effectiveRole),
    isParticipant: effectiveRole === 'participant',
    onboardingComplete: demoUser ? true : userProfile?.onboardingComplete === true,
  };

  return (
    <AuthContext.Provider value={value}>
      {effectiveLoading ? (
        <div style={{
          minHeight: '100vh', display: 'flex', alignItems: 'center',
          justifyContent: 'center', background: '#F8F9FA',
        }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{
              width: 48, height: 48, background: '#7B61FF', borderRadius: 14,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'white', fontSize: 24, fontWeight: 'bold', margin: '0 auto 16px',
            }}>O</div>
            <p style={{ color: '#6C757D', fontSize: '14px' }}>Loading Orin...</p>
          </div>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};
