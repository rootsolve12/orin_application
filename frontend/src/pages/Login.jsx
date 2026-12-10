import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Eye, EyeOff } from 'lucide-react';
import { loginWithEmail, loginWithGoogle } from '../firebase/auth';
import campusImage from '../assets/campus-innovation.webp';

const demoRoles = [['student','Student'],['organizer','Organizer'],['evaluator','Evaluator'],['college','College Admin'],['admin','Super Admin']];
const hostedDemo = import.meta.env.VITE_ORIN_HOSTED_DEMO === 'true';

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function signIn(operation, next) {
    setBusy(true);
    setError('');
    try {
      await operation();
      if (next) navigate(next);
    } catch (cause) {
      setError(['auth/user-not-found','auth/wrong-password','auth/invalid-credential'].includes(cause.code)
        ? 'Check your email and password and try again.' : cause.message);
    } finally { setBusy(false); }
  }

  return <main className="signin-page">
    <section className="signin-art" style={{backgroundImage:`linear-gradient(180deg,#15112728,#151127e8),url(${campusImage})`}}>
      <Link to="/" className="signin-brand"><img src="/master_icon.png" width="32" height="32" alt="" /> ORIN</Link>
      <div className="signin-art-copy"><h2>Make something worth sharing.</h2><p>Academic competitions, projects, and credentials in one workspace.</p></div>
    </section>
    <section className="signin-content">
      <Link to="/" className="signin-back"><ArrowLeft size={16} /> Back to ORIN</Link>
      <h1>Sign in</h1>
      <p className="signin-intro">Access your ORIN workspace.</p>
      {error && <p className="signin-error" role="alert">{error}</p>}
      {hostedDemo && <section className="signin-demo" aria-label="Demo accounts">
        <h2>Choose a demo role</h2>
        <div>{demoRoles.map(([id,label]) => <button type="button" key={id} disabled={busy}
          onClick={() => signIn(() => loginWithEmail(`${id}@orin.example`,'OrinDemo!2026'), id === 'evaluator' ? '/evaluator' : '/')}>{label}</button>)}</div>
      </section>}
      <form className="signin-form" onSubmit={event => {event.preventDefault();void signIn(() => loginWithEmail(email,password));}}>
        <label>Email<input type="email" autoComplete="email" value={email} required onChange={event => setEmail(event.target.value)} /></label>
        <label>Password
          <div className="signin-password"><input type={visible ? 'text' : 'password'} autoComplete="current-password"
            value={password} required onChange={event => setPassword(event.target.value)} />
            <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(value => !value)}>
              {visible ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </label>
        <Link to="/forgot-password">Forgot password?</Link>
        <button className="btn-primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowUpRight size={17}/></button>
      </form>
      {!hostedDemo && <button className="signin-google" type="button" disabled={busy} onClick={() => signIn(loginWithGoogle)}>Continue with Google</button>}
      <p className="signin-create">New to ORIN? <Link to="/signup">Create an account</Link></p>
    </section>
  </main>;
}
