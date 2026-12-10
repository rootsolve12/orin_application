import { useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { useAuth } from '../contexts/AuthContext';
import { updateUserProfile } from '../firebase/firestore';

export default function OrganizerApplication() {
  const { currentUser, userProfile, refreshProfile } = useAuth();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');

  async function apply() {
    setPending(true);
    setMessage('');
    try {
      await currentUser.reload();
      if (!currentUser.emailVerified) {
        await sendEmailVerification(currentUser);
        setMessage('Verification email sent. Follow the link, then return to submit your request.');
        return;
      }
      await updateUserProfile(currentUser.uid, { organizerInterest: true });
      await refreshProfile();
      setMessage('Organizer access requested.');
    } catch {
      setMessage('Could not complete your request. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card" style={{ maxWidth: 560, margin: '32px auto', padding: 24 }}>
      <h1>Organizer access</h1>
      <p>Verified organizers can create and manage academic events. ORIN reviews access requests before granting this role.</p>
      {userProfile?.organizerInterest ? (
        <p role="status">{userProfile.organizerDecision
          ? `${userProfile.organizerDecision.status}${userProfile.organizerDecision.note ? ` · ${userProfile.organizerDecision.note}` : ''}`
          : 'Your request is awaiting review by your College Admin. Sign out and sign back in after approval to refresh your access.'}</p>
      ) : (
        <button className="btn btn-primary" disabled={pending} onClick={apply}>
          {pending ? 'Working…' : 'Request organizer access'}
        </button>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
