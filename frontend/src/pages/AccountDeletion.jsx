import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { requestAccountDeletion } from '../firebase/firestore';

export default function AccountDeletion() {
  const { currentUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function requestDeletion() {
    if (!window.confirm('Send a request to delete your ORIN account and associated personal data?')) return;
    setBusy(true);
    setMessage('');
    try {
      await requestAccountDeletion();
      setMessage('Your deletion request was received and is awaiting review.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={{ maxWidth: 680, margin: '48px auto', padding: 24 }}>
      <h1>Delete your ORIN account</h1>
      <p>ORIN accepts requests to remove your account and associated personal data. Sign in to the account you want removed. A recent sign-in is required to verify that the request came from you.</p>
      <p>ORIN reviews records shared with other participants or institutions before completing the request.</p>
      {currentUser
        ? <button type="button" className="btn-primary" disabled={busy} onClick={requestDeletion}>Request account deletion</button>
        : <p><Link to="/login">Sign in to ORIN</Link>, then return here or open Settings.</p>}
      {message && <p role="status">{message}</p>}
      <p><Link to="/privacy-policy">Privacy policy</Link></p>
    </section>
  );
}
