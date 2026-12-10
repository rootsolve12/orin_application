import { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Check, ChevronRight, ChevronLeft, Sparkles, Plus, Trash2, Eye, EyeOff, Image as ImageIcon, Calendar, MapPin, Globe, Award, Users, Zap, HelpCircle, X, Navigation, LayoutTemplate, Briefcase, FileText, Shield, Info, Save, Layout } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { checkEventReadiness, publishEvent, createEvent, uploadEventBanner, getEvent, getEventRounds, saveEventDraft, updateEvent } from '../firebase/firestore';
import EventContentEditor from '../components/EventContentEditor';
import EventRoundEditor from '../components/EventRoundEditor';
import './event-workspace.css';
import EventCard from '../components/EventCard';

const PHASES = [
  { id: 'identity', label: 'Identity & Vibe', icon: Sparkles, desc: 'Core details & branding' },
  { id: 'logistics', label: 'Logistics', icon: Navigation, desc: 'Time, venue & limits' },
  { id: 'rules', label: 'Rules & Roster', icon: Shield, desc: 'Eligibility & teams' },
  { id: 'rounds', label: 'Rounds', icon: Calendar, desc: 'Competition schedule' },
  { id: 'content', label: 'Event information', icon: Info, desc: 'Optional event sections' },
  { id: 'delivery', label: 'Assessments', icon: Award, desc: 'Submissions & FAQs' }
];

const CATEGORIES = [
  'Hackathons', 'Workshops', 'Seminars', 'Webinars', 
  'Coding Competitions', 'Paper Presentations', 
  'Innovation Challenges', 'Technical'
];

const TEMPLATES = [
  { 
    name: 'Standard Hackathon', 
    icon: Zap,
    preset: {
      category: 'Hackathons', isTeamEvent: true, minTeamSize: 2, maxTeamSize: 4, 
      assessmentType: 'Project Submission', submissionType: 'GitHub Repo & Demo Video',
      tags: 'development, hacking, innovation', eligibility: 'Open to All',
      mode: 'Offline', maxCapacity: 200
    }
  },
  { 
    name: 'Technical Workshop', 
    icon: Briefcase,
    preset: {
      category: 'Workshops', isTeamEvent: false, minTeamSize: 1, maxTeamSize: 1, 
      assessmentType: 'Quiz', submissionType: 'None',
      tags: 'learning, tutorial, hands-on', eligibility: 'Open to All',
      mode: 'Online', maxCapacity: 500
    }
  }
];

const editableFields = [
  'title', 'category', 'difficulty', 'tags', 'bannerUrl', 'date', 'endDate', 'startTime', 'endTime', 'description', 'eligibility',
  'degreeFilter', 'minAcademicYear', 'mode', 'location', 'hallDetails', 'registrationDeadline', 'maxCapacity',
  'waitlistEnabled', 'registrationFeeType', 'registrationFeeAmount', 'isTeamEvent', 'minTeamSize', 'maxTeamSize',
  'faqs', 'resources', 'assessmentType', 'assessmentGuidelines', 'submissionType', 'notificationPrefs',
  'rules', 'submissionGuidelines', 'theme', 'tracks', 'gallery', 'contacts', 'rewards', 'host',
];

function localDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(+date) ? new Date(+date - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '';
}

export default function CreateEvent() {
  const { id } = useParams();
  const { currentUser } = useAuth();
  return id ? <EditEvent key={id} id={id} uid={currentUser?.uid} /> : <EventWizard />;
}

function EditEvent({ id, uid }) {
  const [state, setState] = useState(null);
  useEffect(() => {
    let stopped = false;
    getEvent(id).then(async event => {
      if (!event || event.organizerId !== uid) return { error: true };
      if (['Published', 'Active', 'Paused'].includes(event.status) && event.moderationStatus !== 'Paused') {
        return { published: event };
      }
      if (event.status !== 'Draft' || event.roundSchemaVersion !== 1) return { error: true };
      const rounds = await getEventRounds(event);
      return { fields: Object.fromEntries(editableFields.filter(key => key in event).map(key => [key, event[key]])), rounds };
    }).then(data => { if (!stopped) setState(data); })
      .catch(() => { if (!stopped) setState({ error: true }); });
    return () => { stopped = true; };
  }, [id, uid]);
  if (!state) return <p className="event-workspace" aria-busy="true">Loading event draft…</p>;
  if (state.error) return <p className="event-workspace">This draft could not be opened. <Link to="/organizer">Back to events</Link></p>;
  if (state.published) return <PublishedContentEditor event={state.published} />;
  return <EventWizard draftId={id} initial={state.fields} originalRounds={state.rounds} />;
}

const contentFields = [
  'title', 'description', 'theme', 'rules', 'submissionGuidelines', 'tracks', 'gallery', 'contacts', 'rewards', 'host',
];

function PublishedContentEditor({ event }) {
  const navigate = useNavigate();
  const [fields, setFields] = useState(() => Object.fromEntries(contentFields.filter(key => key in event).map(key => [key, event[key]])));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const change = (key, value) => setFields(previous => ({ ...previous, [key]: value }));

  async function save(submit) {
    submit.preventDefault();
    if (!fields.title?.trim() || !fields.description?.trim()) return;
    setSaving(true);
    setError('');
    try {
      await updateEvent(event.id, { ...fields, title: fields.title.trim() });
      navigate(`/organizer/events/${event.id}`);
    } catch (cause) { setError(cause.message); }
    finally { setSaving(false); }
  }

  return <main className="event-workspace">
    <header className="event-hero">
      <Link to={`/organizer/events/${event.id}`}>Back to command center</Link>
      <h1>Edit published content</h1>
      <p>Update the information students see. The saved round schedule and existing registrations are preserved.</p>
    </header>
    <form className="event-panel" onSubmit={save}>
      <div className="round-editor">
        <label>Title<input required maxLength={160} value={fields.title || ''} onChange={input => change('title', input.target.value)} /></label>
        <label>Overview (Markdown)<textarea required rows="5" maxLength={12000} value={fields.description || ''} onChange={input => change('description', input.target.value)} /></label>
      </div>
      <EventContentEditor event={fields} onChange={change} />
      {error && <p role="alert">{error}</p>}
      <button disabled={saving}>{saving ? 'Saving…' : 'Save published content'}</button>
    </form>
  </main>;
}

function EventWizard({ draftId, initial, originalRounds = [] }) {
  const navigate = useNavigate();
  const { currentUser, userProfile } = useAuth();
  
  const [currentPhase, setCurrentPhase] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [showLivePreview, setShowLivePreview] = useState(window.innerWidth > 1024);
  const [hasAppliedTemplate, setHasAppliedTemplate] = useState(false);

  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);


  // Layout responsiveness
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
      if (window.innerWidth <= 1024) setShowLivePreview(false);
      else setShowLivePreview(true);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Form State
  const [formData, setFormData] = useState({
    roundDefinitions: originalRounds.map(round => ({ ...round, startsAt: localDateTime(round.startsAt), endsAt: localDateTime(round.endsAt) })),
    title: '',
    category: 'Hackathons',
    difficulty: '',
    tags: '',
    bannerUrl: '',
    date: '',
    endDate: '',
    startTime: '09:00',
    endTime: '17:00',
    description: '',
    eligibility: 'Open to All',
    degreeFilter: '',
    minAcademicYear: '1',
    mode: 'Online',
    location: '',
    hallDetails: '',
    registrationDeadline: '',
    maxCapacity: 100,
    waitlistEnabled: false,
    registrationFeeType: 'Free',
    registrationFeeAmount: 0,
    isTeamEvent: false,
    minTeamSize: 2,
    maxTeamSize: 4,
    faqs: [],
    resources: [],
    assessmentType: 'Quiz',
    assessmentGuidelines: '',
    submissionType: 'GitHub Repo & Demo Video',
    notificationPrefs: 'Email & Push Notifications',
    ...initial
  });

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const applyTemplate = (preset) => {
    setFormData(prev => ({ ...prev, ...preset }));
    setHasAppliedTemplate(true);
  };

  const compressImage = (file, maxWidth = 800, maxHeight = 400, quality = 0.7) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > maxWidth) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(dataUrl);
        };
        img.onerror = (err) => reject(err);
      };
      reader.onerror = (err) => reject(err);
    });
  };

  const handleBannerUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Show local preview instantly
    const previewUrl = URL.createObjectURL(file);
    setFormData(prev => ({ ...prev, bannerUrl: previewUrl }));
    setUploadProgress(0);

    try {
      const url = await uploadEventBanner(file, (progress) => {
        setUploadProgress(Math.round(progress));
      });
      setFormData(prev => ({ ...prev, bannerUrl: url }));
      setUploadProgress(null);
    } catch (err) {
      console.warn("Storage upload failed, falling back to compressed Base64:", err);
      try {
        const base64Url = await compressImage(file);
        setFormData(prev => ({ ...prev, bannerUrl: base64Url }));
      } catch (compressErr) {
        console.error("Compression failed:", compressErr);
        alert("Failed to process image.");
      }
      setUploadProgress(null);
    }
  };

  const insertDescriptionOutline = () => setFormData(previous => ({
    ...previous,
    description: previous.description || '## About the event\n\n## What participants will do\n\n## What to bring',
  }));

  // Arrays Manager
  const handleFaqChange = (index, field, value) => {
    const updated = [...formData.faqs];
    updated[index][field] = value;
    setFormData(prev => ({ ...prev, faqs: updated }));
  };
  const addFaq = () => setFormData(prev => ({ ...prev, faqs: [...prev.faqs, { q: '', a: '' }] }));
  const removeFaq = (index) => setFormData(prev => ({ ...prev, faqs: prev.faqs.filter((_, i) => i !== index) }));


  // Saving
  const eventDraft = () => ({ ...formData, roundDefinitions: formData.roundDefinitions.map(round => ({
    ...round, startsAt: round.startsAt ? new Date(round.startsAt).toISOString() : '',
    endsAt: round.endsAt ? new Date(round.endsAt).toISOString() : '',
  })), hostingCollege: userProfile?.institution || '' });

  const save = async event => {
    if (!draftId) return createEvent(currentUser.uid, event);
    await saveEventDraft(draftId, originalRounds, event);
    return draftId;
  };

  const handleSaveDraft = async () => {
    if (!formData.title) return alert("Event Title is required to save a draft!");
    setIsSaving(true);
    try {
      await save(eventDraft());
      navigate('/organizer');
    } catch (err) {
      console.error(err);
      alert("Error saving draft.");
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!formData.title) return alert("Event Title is required!");
    if (!formData.date) return alert("Start Date is required!");
    setIsSaving(true);
    try {
      const event = eventDraft();
      const issues = await checkEventReadiness(event);
      if (issues.length) {
        alert(issues.join('\n'));
        return;
      }
      const eventId = await save(event);
      try {
        await publishEvent(eventId);
      } catch (error) {
        alert(`Draft saved. ${error.message}`);
      }
      navigate('/organizer');
    } catch (err) {
      console.error(err);
      alert(err.message || "Error publishing event.");
    } finally {
      setIsSaving(false);
    }
  };

  const renderPhaseContent = () => {
    switch(currentPhase) {
      case 0: return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', animation: 'fadeIn 0.3s ease-in-out' }}>
          
          {!hasAppliedTemplate && (
            <div style={{ background: 'linear-gradient(135deg, rgba(123, 97, 255, 0.1), rgba(0, 201, 255, 0.05))', borderRadius: '16px', padding: '24px', border: '1px dashed var(--primary)' }}>
              <h3 style={{ fontSize: '15px', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                <LayoutTemplate size={18} color="var(--primary)" /> Quick Start Templates
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
                {TEMPLATES.map((tpl, i) => (
                  <button 
                    key={i} onClick={() => applyTemplate(tpl.preset)}
                    style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px', cursor: 'pointer', textAlign: 'left', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}
                    onMouseOver={e => e.currentTarget.style.borderColor = 'var(--primary)'}
                    onMouseOut={e => e.currentTarget.style.borderColor = 'var(--border-light)'}
                  >
                    <div style={{ background: 'rgba(123, 97, 255, 0.1)', width: '36px', height: '36px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <tpl.icon size={18} color="var(--primary)" />
                    </div>
                    <span style={{ fontWeight: '700', fontSize: '14px', color: 'var(--text)' }}>{tpl.name}</span>
                    <span style={{ fontSize: '11px', color: 'var(--muted-light)' }}>Click to auto-fill form presets</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', border: '1px solid var(--border-light)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '800', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}><FileText size={16} /> Basic Information</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label className="form-label">Event Title <span style={{ color: 'red' }}>*</span></label>
                <input type="text" name="title" value={formData.title} onChange={handleChange} className="form-input" placeholder="e.g. Global AI Hackathon 2026" />
              </div>
              
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px' }}>
                <div>
                  <label className="form-label">Category</label>
                  <select name="category" value={formData.category} onChange={handleChange} className="form-input">
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <label className="form-label">Difficulty
                  <select name="difficulty" value={formData.difficulty} onChange={handleChange} className="form-input">
                    <option value="">Unspecified</option>
                    {['Beginner', 'Intermediate', 'Advanced'].map(level => <option key={level}>{level}</option>)}
                  </select>
                </label>
                <div>
                  <label className="form-label">Keywords / Tags (comma separated)</label>
                  <input type="text" name="tags" value={formData.tags} onChange={handleChange} className="form-input" placeholder="AI, Web3, Innovation" />
                </div>
              </div>
            </div>
          </div>

          <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', border: '1px solid var(--border-light)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '800', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}><ImageIcon size={16} /> Visual Branding</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ position: 'relative', width: '100%', height: '180px', borderRadius: '12px', background: 'var(--bg-light)', border: '2px dashed var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {formData.bannerUrl ? (
                  <img src={formData.bannerUrl} alt="Banner Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', color: 'var(--muted-light)' }}>
                    <ImageIcon size={32} opacity={0.5} />
                    <span style={{ fontSize: '13px', fontWeight: '600' }}>Click or drag to upload banner (1200x600px)</span>
                  </div>
                )}
                {uploadProgress !== null && (
                  <div style={{
                    position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                    color: 'white', gap: '12px', padding: '0 24px', zIndex: 10
                  }}>
                    <span style={{ fontSize: '12px', fontWeight: '700' }}>Uploading banner... {uploadProgress}%</span>
                    <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.2)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{ width: `${uploadProgress}%`, height: '100%', background: '#7B61FF', transition: 'width 0.1s ease' }} />
                    </div>
                  </div>
                )}
                <input type="file" accept="image/*" onChange={handleBannerUpload} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
              </div>
            </div>
          </div>

          <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', border: '1px solid var(--border-light)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h4 style={{ fontSize: '14px', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px' }}><Info size={16} /> Event Description</h4>
              <button onClick={insertDescriptionOutline} disabled={Boolean(formData.description)} style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'linear-gradient(90deg, #7B61FF, #00C9FF)', color: 'white', border: 'none', padding: '6px 12px', borderRadius: '8px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}>
                <Sparkles size={12} /> Insert markdown outline
              </button>
            </div>
            <textarea name="description" value={formData.description} onChange={handleChange} className="form-input" rows="8" placeholder="Describe the objectives, schedule highlights, and prizes..." style={{ resize: 'vertical' }} />
          </div>
        </div>
      );
      
      case 1: return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', animation: 'fadeIn 0.3s ease-in-out' }}>
          <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', border: '1px solid var(--border-light)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '800', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}><Calendar size={16} /> Schedule Overview</h4>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px' }}>
              <div>
                <label className="form-label">Start Date <span style={{ color: 'red' }}>*</span></label>
                <input type="date" name="date" value={formData.date} onChange={handleChange} className="form-input" />
              </div>
              <div>
                <label className="form-label">Start Time</label>
                <input type="time" name="startTime" value={formData.startTime} onChange={handleChange} className="form-input" />
              </div>
              <div>
                <label className="form-label">End Date</label>
                <input type="date" name="endDate" value={formData.endDate} onChange={handleChange} className="form-input" />
              </div>
              <div>
                <label className="form-label">End Time</label>
                <input type="time" name="endTime" value={formData.endTime} onChange={handleChange} className="form-input" />
              </div>
            </div>
          </div>

          <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', border: '1px solid var(--border-light)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '800', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}><MapPin size={16} /> Venue & Mode</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label className="form-label">Event Mode</label>
                <div style={{ display: 'flex', gap: '12px' }}>
                  {['Online', 'Offline', 'Hybrid'].map(mode => (
                    <label key={mode} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px', background: formData.mode === mode ? 'rgba(123, 97, 255, 0.1)' : 'var(--bg-light)', border: `2px solid ${formData.mode === mode ? 'var(--primary)' : 'transparent'}`, borderRadius: '12px', cursor: 'pointer', fontWeight: '600', fontSize: '13px', color: formData.mode === mode ? 'var(--primary)' : 'var(--text-light)' }}>
                      <input type="radio" name="mode" value={mode} checked={formData.mode === mode} onChange={handleChange} style={{ display: 'none' }} />
                      {mode === 'Online' ? <Globe size={16} /> : mode === 'Offline' ? <MapPin size={16} /> : <Users size={16} />}
                      {mode}
                    </label>
                  ))}
                </div>
              </div>
              
              {formData.mode !== 'Online' && (
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px' }}>
                  <div>
                    <label className="form-label">Location / City</label>
                    <input type="text" name="location" value={formData.location} onChange={handleChange} className="form-input" placeholder="e.g. Bangalore, India" />
                  </div>
                  <div>
                    <label className="form-label">Venue / Hall Details</label>
                    <input type="text" name="hallDetails" value={formData.hallDetails} onChange={handleChange} className="form-input" placeholder="e.g. Tech Park Main Auditorium" />
                  </div>
                </div>
              )}
            </div>
          </div>
          
          <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', border: '1px solid var(--border-light)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '800', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}><Users size={16} /> Capacity & Registration</h4>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px' }}>
              <div>
                <label className="form-label">Registration Deadline</label>
                <input type="date" name="registrationDeadline" value={formData.registrationDeadline} onChange={handleChange} className="form-input" />
              </div>
              <div>
                <label className="form-label">Max Capacity (Pax)</label>
                <input type="number" name="maxCapacity" value={formData.maxCapacity} onChange={handleChange} className="form-input" />
              </div>
              <label>
                <input type="checkbox" name="waitlistEnabled" checked={formData.waitlistEnabled} onChange={handleChange} />
                {' '}Enable automatic waitlist promotion when a seat opens
              </label>
            </div>
          </div>
        </div>
      );

      case 2: return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', animation: 'fadeIn 0.3s ease-in-out' }}>
          <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', border: '1px solid var(--border-light)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '800', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}><Shield size={16} /> Eligibility Criteria</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label className="form-label">Who can apply?</label>
                <select name="eligibility" value={formData.eligibility} onChange={handleChange} className="form-input">
                  <option>Open to All</option>
                  <option>In-Campus (Restricted to Hosting College)</option>
                  <option>University Students Only</option>
                  <option>Working Professionals Only</option>
                  <option>Women Only</option>
                  <option>Invite Only</option>
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px' }}>
                <div>
                  <label className="form-label">Specific Degree (Optional)</label>
                  <input type="text" name="degreeFilter" value={formData.degreeFilter} onChange={handleChange} className="form-input" placeholder="e.g. B.Tech CS, MCA" />
                </div>
                <div>
                  <label className="form-label">Minimum Academic Year</label>
                  <select name="minAcademicYear" value={formData.minAcademicYear} onChange={handleChange} className="form-input">
                    <option value="1">1st Year & Above</option>
                    <option value="2">2nd Year & Above</option>
                    <option value="3">3rd Year & Above</option>
                    <option value="4">4th Year Only</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', border: '1px solid var(--border-light)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '800', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}><Users size={16} /> Team Settings</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'var(--bg-light)', padding: '16px', borderRadius: '12px', cursor: 'pointer' }}>
                <div style={{ width: '20px', height: '20px', borderRadius: '4px', border: '2px solid var(--primary)', background: formData.isTeamEvent ? 'var(--primary)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {formData.isTeamEvent && <Check size={14} color="white" />}
                </div>
                <input type="checkbox" name="isTeamEvent" checked={formData.isTeamEvent} onChange={handleChange} style={{ display: 'none' }} />
                <div>
                  <span style={{ fontWeight: '700', fontSize: '14px', display: 'block' }}>Allow Team Participation</span>
                  <span style={{ fontSize: '12px', color: 'var(--muted-light)' }}>Participants can form teams and submit joint projects.</span>
                </div>
              </label>

              {formData.isTeamEvent && (
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px', padding: '16px', background: 'rgba(123, 97, 255, 0.05)', borderRadius: '12px', border: '1px dashed var(--primary)' }}>
                  <div>
                    <label className="form-label">Min Team Size</label>
                    <input type="number" name="minTeamSize" value={formData.minTeamSize} onChange={handleChange} className="form-input" min="1" />
                  </div>
                  <div>
                    <label className="form-label">Max Team Size</label>
                    <input type="number" name="maxTeamSize" value={formData.maxTeamSize} onChange={handleChange} className="form-input" min="2" />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', border: '1px solid var(--border-light)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '800', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}><Award size={16} /> Registration Fees</h4>
            <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
              {['Free', 'Paid'].map(fee => (
                <label key={fee} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px', background: formData.registrationFeeType === fee ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-light)', border: `2px solid ${formData.registrationFeeType === fee ? '#10B981' : 'transparent'}`, borderRadius: '12px', cursor: 'pointer', fontWeight: '600', fontSize: '13px', color: formData.registrationFeeType === fee ? '#10B981' : 'var(--text-light)' }}>
                  <input type="radio" name="registrationFeeType" value={fee} checked={formData.registrationFeeType === fee} onChange={handleChange} style={{ display: 'none' }} />
                  {fee}
                </label>
              ))}
            </div>
            {formData.registrationFeeType === 'Paid' && (
              <div>
                <label className="form-label">Amount (₹)</label>
                <input type="number" name="registrationFeeAmount" value={formData.registrationFeeAmount} onChange={handleChange} className="form-input" min="0" />
              </div>
            )}
          </div>
        </div>
      );

      case 3: return <EventRoundEditor rounds={formData.roundDefinitions}
        onChange={roundDefinitions => setFormData(previous => ({ ...previous, roundDefinitions }))} />;
      case 4: return <EventContentEditor event={formData}
        onChange={(key, value) => setFormData(previous => ({ ...previous, [key]: value }))} />;
      case 5: return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', animation: 'fadeIn 0.3s ease-in-out' }}>
          <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', border: '1px solid var(--border-light)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '800', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}><FileText size={16} /> Deliverables</h4>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px' }}>
              <div>
                <label className="form-label">Screening / Assessment</label>
                <select name="assessmentType" value={formData.assessmentType} onChange={handleChange} className="form-input">
                  <option>Quiz</option>
                  <option>Coding Challenge</option>
                  <option>Project Proposal</option>
                  <option>Direct Entry</option>
                </select>
              </div>
              <div>
                <label className="form-label">Final Submission Format</label>
                <select name="submissionType" value={formData.submissionType} onChange={handleChange} className="form-input">
                  <option>GitHub Repo & Demo Video</option>
                  <option>PDF Presentation / Research Paper</option>
                  <option>Figma Prototype Link</option>
                  <option>None</option>
                </select>
              </div>
            </div>
          </div>

          <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', border: '1px solid var(--border-light)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h4 style={{ fontSize: '14px', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px' }}><HelpCircle size={16} /> Frequently Asked Questions</h4>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {formData.faqs.map((faq, index) => (
                <div key={index} style={{ display: 'flex', gap: '12px', background: 'var(--bg-light)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-light)' }}>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <input type="text" value={faq.q} onChange={e => handleFaqChange(index, 'q', e.target.value)} className="form-input" placeholder="Question" style={{ background: 'var(--surface)' }} />
                    <textarea value={faq.a} onChange={e => handleFaqChange(index, 'a', e.target.value)} className="form-input" placeholder="Answer" rows="2" style={{ background: 'var(--surface)', resize: 'vertical' }} />
                  </div>
                  <button onClick={() => removeFaq(index)} style={{ background: 'none', border: 'none', color: '#EF4444', cursor: 'pointer', alignSelf: 'flex-start', padding: '8px' }} title="Remove FAQ">
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              <button onClick={addFaq} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px', background: 'var(--surface)', border: '1px dashed var(--primary)', color: 'var(--primary)', borderRadius: '12px', cursor: 'pointer', justifyContent: 'center', fontWeight: '700', fontSize: '13px' }}>
                <Plus size={16} /> Add Custom Question
              </button>
            </div>
          </div>
        </div>
      );
      default: return null;
    }
  };

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'var(--background)', zIndex: 9999, display: 'flex', flexDirection: 'column' }}>
      
      {/* Top Application Header */}
      <div style={{ height: '70px', background: 'var(--surface)', borderBottom: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px', zIndex: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button onClick={() => navigate('/organizer')} style={{ width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-light)', border: 'none', borderRadius: '50%', cursor: 'pointer' }}>
            <X size={20} color="var(--text)" />
          </button>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '800', color: 'var(--text)', margin: 0 }}>{draftId ? 'Edit event draft' : 'Create event'}</h2>
            <span style={{ fontSize: '12px', color: 'var(--muted-light)', fontWeight: '600' }}>{isSaving ? 'Saving progress...' : 'Save a draft at any step'}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button onClick={() => setShowLivePreview(!showLivePreview)} className="desktop-only" style={{ background: showLivePreview ? 'rgba(123, 97, 255, 0.1)' : 'var(--bg-light)', color: showLivePreview ? 'var(--primary)' : 'var(--text-light)', border: 'none', borderRadius: '10px', padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: '700', fontSize: '13px', transition: 'all 0.2s' }}>
            {showLivePreview ? <EyeOff size={16} /> : <Eye size={16} />} {showLivePreview ? 'Hide Preview' : 'Show Live Preview'}
          </button>
        </div>
      </div>

      {/* Main Content Area: Split Screen */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        
        {/* Left Form Panel */}
        <div style={{ flex: showLivePreview ? '0 0 60%' : '1', display: 'flex', flexDirection: 'column', background: 'var(--bg-light)', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)', borderRight: showLivePreview ? '1px solid var(--border-light)' : 'none' }}>
          
          {/* Horizontal Stepper Component */}
          <div style={{ background: 'var(--surface)', padding: isMobile ? '16px 12px' : '24px 32px', borderBottom: '1px solid var(--border-light)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', position: 'relative' }}>
              <div style={{ position: 'absolute', top: isMobile ? '18px' : '24px', left: '0', right: '0', height: '2px', background: 'var(--border-light)', zIndex: 1 }} />
              <div style={{ position: 'absolute', top: isMobile ? '18px' : '24px', left: '0', height: '2px', background: 'var(--primary)', zIndex: 1, width: `${(currentPhase / (PHASES.length - 1)) * 100}%`, transition: 'width 0.3s ease' }} />
              
              {PHASES.map((phase, idx) => {
                const isActive = currentPhase === idx;
                const isCompleted = currentPhase > idx;
                return (
                  <button 
                    key={phase.id}
                    aria-label={phase.label}
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => setCurrentPhase(idx)}
                    style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', background: 'none', border: 'none', cursor: 'pointer', minWidth: isMobile ? 'auto' : '80px', flex: isMobile ? 1 : 'none' }}
                  >
                    <div style={{ width: isMobile ? '36px' : '48px', height: isMobile ? '36px' : '48px', borderRadius: '50%', background: isActive ? 'var(--primary)' : isCompleted ? '#10B981' : 'white', border: `2px solid ${isActive ? 'var(--primary)' : isCompleted ? '#10B981' : 'var(--border-light)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: isActive || isCompleted ? 'white' : 'var(--muted-light)', transition: 'all 0.3s ease', boxShadow: isActive ? '0 4px 12px rgba(123, 97, 255, 0.3)' : 'none' }}>
                      {isCompleted ? <Check size={isMobile ? 16 : 20} strokeWidth={3} /> : <phase.icon size={isMobile ? 16 : 20} />}
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <span style={{ fontSize: isMobile ? '10px' : '12px', fontWeight: '800', color: isActive ? 'var(--primary)' : isCompleted ? 'var(--text)' : 'var(--muted-light)', display: isMobile && !isActive ? 'none' : 'block' }}>{phase.label}</span>
                      <span className="desktop-only" style={{ fontSize: '10px', color: 'var(--muted-light)', marginTop: '2px' }}>{phase.desc}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Form Scroll Area */}
          <div style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '16px' : '32px', paddingBottom: '100px' }}>
            <div style={{ maxWidth: '800px', margin: '0 auto' }}>
              {renderPhaseContent()}
            </div>
          </div>

        </div>

        {/* Right Live Preview Panel */}
        {showLivePreview && (
          <div className="desktop-only" style={{ flex: '0 0 40%', background: 'var(--background)', overflowY: 'auto', padding: '32px' }}>
            <div style={{ maxWidth: '500px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
              
              <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '24px', border: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(123, 97, 255, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Layout size={20} color="var(--primary)" />
                </div>
                <div>
                  <h3 style={{ fontSize: '15px', fontWeight: '800', margin: 0 }}>Live Student Preview</h3>
                  <p style={{ fontSize: '12px', color: 'var(--muted-light)', margin: '2px 0 0 0' }}>This is how participants will see your event card.</p>
                </div>
              </div>

              {/* Event Card Component Injection for real-time visualization */}
              <div style={{ pointerEvents: 'none', transform: 'scale(0.95)', transformOrigin: 'top center' }}>
                <EventCard event={{
                  id: 'preview',
                  title: formData.title || 'Event Title Preview',
                  category: formData.category,
                  date: formData.date || new Date().toISOString(),
                  location: formData.mode === 'Online' ? 'Virtual / Online' : (formData.location || 'Location TBD'),
                  mode: formData.mode,
                  registeredCount: 0,
                  maxCapacity: formData.maxCapacity,
                  description: formData.description || 'Event description will appear here.',
                  image: formData.bannerUrl,
                  isTeamEvent: formData.isTeamEvent
                }} />
              </div>

            </div>
          </div>
        )}

      </div>

      {/* Floating Bottom Action Bar */}
      <div style={{ position: 'fixed', bottom: '0', left: '0', right: showLivePreview ? '40%' : '0', height: '80px', background: 'rgba(255, 255, 255, 0.9)', backdropFilter: 'blur(20px)', borderTop: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: isMobile ? '0 12px' : '0 32px', zIndex: 20 }}>
        <button 
          onClick={() => setCurrentPhase(Math.max(0, currentPhase - 1))} 
          disabled={currentPhase === 0}
          style={{ background: 'var(--bg-light)', border: 'none', borderRadius: '12px', padding: isMobile ? '12px 10px' : '12px 20px', display: 'flex', alignItems: 'center', gap: '8px', cursor: currentPhase === 0 ? 'not-allowed' : 'pointer', fontWeight: '700', fontSize: '14px', color: currentPhase === 0 ? 'var(--muted-light)' : 'var(--text)', opacity: currentPhase === 0 ? 0.5 : 1 }}
        >
          <ChevronLeft size={18} /> {isMobile ? '' : 'Back'}
        </button>
        
        <div style={{ display: 'flex', gap: isMobile ? '8px' : '16px' }}>
          <button 
            onClick={handleSaveDraft} 
            disabled={isSaving} 
            style={{ background: 'var(--surface)', color: 'var(--primary)', border: '1px solid var(--primary)', borderRadius: '12px', padding: isMobile ? '12px 12px' : '12px 24px', fontSize: '14px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <Save size={18} /> {isSaving ? 'Saving...' : (isMobile ? 'Draft' : 'Save Draft')}
          </button>
          
          {currentPhase < PHASES.length - 1 ? (
            <button 
              onClick={() => setCurrentPhase(currentPhase + 1)} 
              className="btn-primary" 
              style={{ padding: isMobile ? '12px 16px' : '12px 24px', fontSize: '14px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              {isMobile ? 'Next' : 'Continue'} <ChevronRight size={18} />
            </button>
          ) : (
            <button 
              onClick={handlePublish} 
              disabled={isSaving} 
              className="btn-primary" 
              style={{ background: '#10B981', padding: '12px 32px', fontSize: '14px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 15px rgba(16, 185, 129, 0.3)' }}
            >
              <Sparkles size={18} /> {isSaving ? 'Publishing...' : 'Publish Event'}
            </button>
          )}
        </div>
      </div>

    </div>
  );
}
