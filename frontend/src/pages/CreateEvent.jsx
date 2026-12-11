import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Check, ChevronRight, ChevronLeft, Sparkles, Plus, Trash2, Eye, EyeOff,
  Image as ImageIcon, Calendar, MapPin, Globe, Award, Users, Zap, HelpCircle,
  X, Navigation, FileText, Shield, Info, Save, Layout, ArrowUp, ArrowDown,
  Phone, Trophy, Building2, Layers
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  checkEventReadiness, publishEvent, createEvent, updateEvent,
  uploadEventBanner, getEvent, getEventRounds
} from '../firebase/firestore';
import EventCard from '../components/EventCard';

const PHASES = [
  { id: 'identity', label: 'Identity & Vibe', required: true, icon: Sparkles },
  { id: 'logistics', label: 'Logistics', required: true, icon: Navigation },
  { id: 'rules', label: 'Rules & Roster', required: true, icon: Shield },
  { id: 'rounds', label: 'Rounds', required: true, icon: Layers },
  { id: 'tracks', label: 'Theme & Tracks', required: false, icon: Zap },
  { id: 'details', label: 'Details & Specs', required: false, icon: FileText },
  { id: 'gallery', label: 'Media Gallery', required: false, icon: ImageIcon },
  { id: 'contacts', label: 'Support Contacts', required: false, icon: Phone },
  { id: 'rewards', label: 'Rewards & Prizes', required: false, icon: Trophy },
  { id: 'host', label: 'About Host', required: false, icon: Building2 },
  { id: 'faqs', label: 'Assessments & FAQs', required: false, icon: HelpCircle },
];

const CATEGORIES = [
  'Hackathons', 'Workshops', 'Seminars', 'Webinars',
  'Coding Competitions', 'Paper Presentations',
  'Innovation Challenges', 'Technical'
];

const ROUND_TYPES = ['Registration', 'Quiz', 'Submission', 'Interview', 'Review', 'Results', 'Certification', 'General'];

export default function CreateEvent() {
  const { id: editEventId } = useParams();
  const isEditMode = Boolean(editEventId);
  const navigate = useNavigate();
  const { currentUser, userProfile } = useAuth();

  const [currentPhase, setCurrentPhase] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(isEditMode);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [showLivePreview, setShowLivePreview] = useState(window.innerWidth > 1080);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
      if (window.innerWidth <= 1080) setShowLivePreview(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [formData, setFormData] = useState({
    title: '',
    category: 'Hackathons',
    difficulty: 'Intermediate',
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
    rounds: [
      { id: 'round-1', name: 'Registration & Screening', type: 'Registration', startDate: '', endDate: '', instructions: '', cutoffCount: '', quizUrl: '', meetingUrl: '' },
    ],
    themeIntro: '',
    tracks: [],
    details: '',
    assessmentGuidelines: '',
    gallery: [],
    contacts: [],
    rewards: [],
    hostingCollege: userProfile?.institution || '',
    hostDepartment: userProfile?.department || '',
    hostLogo: '',
    aboutHost: '',
    faqs: [{ q: 'Do I need a team to participate?', a: 'Check the team rules section for participation limits.' }],
    resources: [],
    assessmentType: 'Quiz',
    submissionType: 'GitHub Repo & Demo Video',
  });

  useEffect(() => {
    if (!editEventId) return;
    let active = true;
    Promise.all([getEvent(editEventId), getEventRounds(editEventId)])
      .then(([ev, subRounds]) => {
        if (!active || !ev) return;
        const resolvedRounds = subRounds.length > 0
          ? subRounds
          : (Array.isArray(ev.rounds) && ev.rounds.length > 0
              ? ev.rounds.map((r, i) => (typeof r === 'string'
                  ? { id: `round-${i + 1}`, name: r, type: 'General', startDate: '', endDate: '', instructions: '', cutoffCount: '' }
                  : r))
              : formData.rounds);
        setFormData((prev) => ({
          ...prev,
          ...ev,
          tags: Array.isArray(ev.tags) ? ev.tags.join(', ') : (ev.tags || ''),
          rounds: resolvedRounds,
          description: ev.aboutText ?? ev.description ?? '',
          themeIntro: ev.themeAndTracks?.intro ?? ev.themeIntro ?? '',
          tracks: ev.themeAndTracks?.tracks ?? (Array.isArray(ev.tracks) ? ev.tracks : []),
          gallery: Array.isArray(ev.gallery) ? ev.gallery : [],
          contacts: Array.isArray(ev.contacts) ? ev.contacts : [],
          rewards: Array.isArray(ev.rewards) ? ev.rewards : [],
          faqs: Array.isArray(ev.faqs) ? ev.faqs : [],
          resources: Array.isArray(ev.resources) ? ev.resources : [],
        }));
      })
      .finally(() => { if (active) setLoadingExisting(false); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editEventId]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleBannerUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadProgress(0);
    try {
      const url = await uploadEventBanner(file, (p) => setUploadProgress(Math.round(p)));
      setFormData((prev) => ({ ...prev, bannerUrl: url }));
    } catch {
      alert('Banner upload failed. You can also paste an HTTPS image URL.');
    } finally {
      setUploadProgress(null);
    }
  };

  // Rounds CRUD & Reordering
  const addRound = () => {
    setFormData((prev) => ({
      ...prev,
      rounds: [
        ...prev.rounds,
        { id: `round-${prev.rounds.length + 1}-${Date.now()}`, name: `Round ${prev.rounds.length + 1}`, type: 'Submission', startDate: '', endDate: '', instructions: '', cutoffCount: '', quizUrl: '', meetingUrl: '' },
      ],
    }));
  };

  const updateRound = (idx, field, value) => {
    setFormData((prev) => {
      const next = [...prev.rounds];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, rounds: next };
    });
  };

  const removeRound = (idx) => {
    if (formData.rounds.length <= 1) return alert('At least 1 round is required.');
    setFormData((prev) => ({ ...prev, rounds: prev.rounds.filter((_, i) => i !== idx) }));
  };

  const moveRound = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= formData.rounds.length) return;
    setFormData((prev) => {
      const next = [...prev.rounds];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, rounds: next };
    });
  };

  // Generic list helpers for optional sections
  const addListItem = (key, template) => setFormData((prev) => ({ ...prev, [key]: [...prev[key], template] }));
  const updateListItem = (key, idx, field, value) => setFormData((prev) => {
    const next = [...prev[key]];
    next[idx] = { ...next[idx], [field]: value };
    return { ...prev, [key]: next };
  });
  const removeListItem = (key, idx) => setFormData((prev) => ({ ...prev, [key]: prev[key].filter((_, i) => i !== idx) }));

  const validateRequired = () => {
    if (!formData.title.trim()) return 'Event Title is required.';
    if (!formData.rounds.length || formData.rounds.some((r) => !String(r.name || '').trim())) {
      return 'Add at least 1 round with a valid name.';
    }
    return null;
  };

  const buildPayload = () => ({
    ...formData,
    maxCapacity: Number(formData.maxCapacity) || 0,
    minTeamSize: Number(formData.minTeamSize) || 1,
    maxTeamSize: Number(formData.maxTeamSize) || 4,
    registrationFeeAmount: Number(formData.registrationFeeAmount) || 0,
    hostingCollege: formData.hostingCollege || userProfile?.institution || '',
    organizerName: userProfile?.displayName || currentUser?.displayName || 'Orin Organizer',
    rounds: formData.rounds.map((r, idx) => ({
      ...r,
      id: r.id || `round-${idx + 1}`,
      cutoffCount: r.cutoffCount ? Number(r.cutoffCount) : null,
      order: idx,
    })),
  });

  const handleSaveDraft = async () => {
    const errMsg = validateRequired();
    if (errMsg) return alert(errMsg);
    setIsSaving(true);
    try {
      const payload = buildPayload();
      if (isEditMode) {
        await updateEvent(editEventId, payload);
        navigate(`/organizer/events/${editEventId}`);
      } else {
        const newId = await createEvent(currentUser.uid, { ...payload, status: 'Draft' });
        navigate(`/organizer/events/${newId}`);
      }
    } catch (err) {
      alert(err.message || 'Error saving event.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublish = async () => {
    const errMsg = validateRequired();
    if (errMsg) return alert(errMsg);
    setIsSaving(true);
    try {
      const payload = buildPayload();
      const issues = await checkEventReadiness(payload);
      if (issues.length) {
        alert(issues.join('\n'));
        return;
      }
      const targetId = isEditMode ? editEventId : await createEvent(currentUser.uid, payload);
      if (isEditMode) {
        await updateEvent(editEventId, payload);
      }
      try {
        await publishEvent(targetId);
      } catch (pubErr) {
        alert(`Event saved. ${pubErr.message}`);
      }
      navigate(`/organizer/events/${targetId}`);
    } catch (err) {
      alert(err.message || 'Error publishing event.');
    } finally {
      setIsSaving(false);
    }
  };

  if (loadingExisting) {
    return <div style={{ padding: 60, textAlign: 'center', color: 'var(--muted-light)' }}>Loading event wizard...</div>;
  }

  const phase = PHASES[currentPhase];

  const renderPhaseContent = () => {
    switch (currentPhase) {
      case 0:
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="orin-wizard-card">
              <h4><FileText size={16} /> Basic Information</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label className="form-label">Event Title *</label>
                  <input type="text" name="title" value={formData.title} onChange={handleChange} className="form-input" placeholder="e.g. Global AI Hackathon 2027" />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr', gap: 14 }}>
                  <div>
                    <label className="form-label">Category</label>
                    <select name="category" value={formData.category} onChange={handleChange} className="form-input">
                      {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="form-label">Difficulty</label>
                    <select name="difficulty" value={formData.difficulty} onChange={handleChange} className="form-input">
                      {['Beginner', 'Intermediate', 'Advanced'].map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="form-label">Tags (comma separated)</label>
                    <input type="text" name="tags" value={formData.tags} onChange={handleChange} className="form-input" placeholder="AI, Web, Robotics" />
                  </div>
                </div>
              </div>
            </div>

            <div className="orin-wizard-card">
              <h4><ImageIcon size={16} /> Visual Branding</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <input type="url" name="bannerUrl" value={formData.bannerUrl} onChange={handleChange} className="form-input" placeholder="Paste banner HTTPS URL or upload below" />
                <input type="file" accept="image/*" onChange={handleBannerUpload} />
                {uploadProgress !== null && <span style={{ fontSize: 12 }}>Uploading {uploadProgress}%...</span>}
              </div>
            </div>

            <div className="orin-wizard-card">
              <h4><Info size={16} /> Overview Description (Markdown supported)</h4>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                className="form-input"
                rows={7}
                placeholder="Write with **bold**, ## headings, and - bullet points..."
              />
            </div>
          </div>
        );

      case 1:
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="orin-wizard-card">
              <h4><Calendar size={16} /> Schedule & Registration Cutoff</h4>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 14 }}>
                <div>
                  <label className="form-label">Start Date *</label>
                  <input type="date" name="date" value={formData.date} onChange={handleChange} className="form-input" />
                </div>
                <div>
                  <label className="form-label">End Date</label>
                  <input type="date" name="endDate" value={formData.endDate} onChange={handleChange} className="form-input" />
                </div>
                <div>
                  <label className="form-label">Registration Deadline *</label>
                  <input type="date" name="registrationDeadline" value={formData.registrationDeadline} onChange={handleChange} className="form-input" />
                </div>
                <div>
                  <label className="form-label">Max Capacity (0 = unlimited)</label>
                  <input type="number" name="maxCapacity" min="0" value={formData.maxCapacity} onChange={handleChange} className="form-input" />
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, fontSize: 13, fontWeight: 600 }}>
                <input type="checkbox" name="waitlistEnabled" checked={formData.waitlistEnabled} onChange={handleChange} />
                Enable automatic waitlist promotion when a seat opens
              </label>
            </div>

            <div className="orin-wizard-card">
              <h4><MapPin size={16} /> Format & Venue</h4>
              <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
                {['Online', 'Offline', 'Hybrid'].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFormData((p) => ({ ...p, mode }))}
                    style={{
                      flex: 1, padding: 12, borderRadius: 10, cursor: 'pointer', fontWeight: 700,
                      border: formData.mode === mode ? '2px solid var(--primary)' : '1px solid var(--border-light)',
                      background: formData.mode === mode ? 'var(--primary-light)' : 'var(--bg-light)',
                      color: formData.mode === mode ? 'var(--primary)' : 'var(--text-light)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    }}
                  >
                    {mode === 'Online' ? <Globe size={15} /> : <MapPin size={15} />} {mode}
                  </button>
                ))}
              </div>
              {formData.mode !== 'Online' && (
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 14 }}>
                  <div>
                    <label className="form-label">City / Campus *</label>
                    <input type="text" name="location" value={formData.location} onChange={handleChange} className="form-input" />
                  </div>
                  <div>
                    <label className="form-label">Hall / Room Details</label>
                    <input type="text" name="hallDetails" value={formData.hallDetails} onChange={handleChange} className="form-input" />
                  </div>
                </div>
              )}
            </div>
          </div>
        );

      case 2:
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="orin-wizard-card">
              <h4><Shield size={16} /> Eligibility Criteria</h4>
              <select name="eligibility" value={formData.eligibility} onChange={handleChange} className="form-input" style={{ marginBottom: 14 }}>
                <option>Open to All</option>
                <option>In-Campus (Restricted to Hosting College)</option>
                <option>University Students Only</option>
                <option>Working Professionals Only</option>
              </select>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 14 }}>
                <div>
                  <label className="form-label">Degree Filter (Optional)</label>
                  <input type="text" name="degreeFilter" value={formData.degreeFilter} onChange={handleChange} className="form-input" placeholder="e.g. B.Tech, M.Sc" />
                </div>
                <div>
                  <label className="form-label">Fee Type</label>
                  <select name="registrationFeeType" value={formData.registrationFeeType} onChange={handleChange} className="form-input">
                    <option value="Free">Free</option>
                    <option value="Paid">Paid</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="orin-wizard-card">
              <h4><Users size={16} /> Team Participation</h4>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 14 }}>
                <input type="checkbox" name="isTeamEvent" checked={formData.isTeamEvent} onChange={handleChange} />
                Allow Team Participation
              </label>
              {formData.isTeamEvent && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginTop: 14 }}>
                  <div>
                    <label className="form-label">Min Team Size</label>
                    <input type="number" name="minTeamSize" min="1" max="20" value={formData.minTeamSize} onChange={handleChange} className="form-input" />
                  </div>
                  <div>
                    <label className="form-label">Max Team Size</label>
                    <input type="number" name="maxTeamSize" min="1" max="20" value={formData.maxTeamSize} onChange={handleChange} className="form-input" />
                  </div>
                </div>
              )}
            </div>
          </div>
        );

      case 3:
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="orin-wizard-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h4 style={{ margin: 0 }}><Layers size={16} /> Organizer-Defined Rounds (Min 1 required)</h4>
                  <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted-light)' }}>
                    Build your custom competition pipeline. Reorder, rename, or set round types freely.
                  </p>
                </div>
                <button type="button" onClick={addRound} className="btn-primary" style={{ padding: '8px 14px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Plus size={14} /> Add Round
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {formData.rounds.map((round, idx) => (
                  <div key={round.id || idx} style={{ padding: 16, borderRadius: 14, background: 'var(--bg-light)', border: '1px solid var(--border-light)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 13, color: 'var(--primary)' }}>Round {idx + 1}</strong>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" onClick={() => moveRound(idx, -1)} disabled={idx === 0} title="Move up" style={{ padding: 6, borderRadius: 6, border: '1px solid var(--border-light)', background: 'var(--surface)', cursor: 'pointer' }}><ArrowUp size={13} /></button>
                        <button type="button" onClick={() => moveRound(idx, 1)} disabled={idx === formData.rounds.length - 1} title="Move down" style={{ padding: 6, borderRadius: 6, border: '1px solid var(--border-light)', background: 'var(--surface)', cursor: 'pointer' }}><ArrowDown size={13} /></button>
                        <button type="button" onClick={() => removeRound(idx)} title="Delete round" style={{ padding: 6, borderRadius: 6, border: '1px solid var(--border-light)', background: 'var(--surface)', color: '#EF4444', cursor: 'pointer' }}><Trash2 size={13} /></button>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.4fr 1fr 0.7fr', gap: 10 }}>
                      <div>
                        <label className="form-label">Round Name *</label>
                        <input type="text" className="form-input" value={round.name} onChange={(e) => updateRound(idx, 'name', e.target.value)} placeholder="e.g. Idea Pitch" />
                      </div>
                      <div>
                        <label className="form-label">Round Type</label>
                        <select className="form-input" value={round.type} onChange={(e) => updateRound(idx, 'type', e.target.value)}>
                          {ROUND_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="form-label">Cutoff (Optional)</label>
                        <input type="number" min="1" className="form-input" value={round.cutoffCount || ''} onChange={(e) => updateRound(idx, 'cutoffCount', e.target.value)} placeholder="e.g. 20" />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 10 }}>
                      <div>
                        <label className="form-label">Start Date</label>
                        <input type="date" className="form-input" value={round.startDate || ''} onChange={(e) => updateRound(idx, 'startDate', e.target.value)} />
                      </div>
                      <div>
                        <label className="form-label">End / Deadline Date</label>
                        <input type="date" className="form-input" value={round.endDate || ''} onChange={(e) => updateRound(idx, 'endDate', e.target.value)} />
                      </div>
                    </div>

                    {round.type === 'Quiz' && (
                      <div>
                        <label className="form-label">Quiz / Assessment URL (HTTPS)</label>
                        <input type="url" className="form-input" value={round.quizUrl || ''} onChange={(e) => updateRound(idx, 'quizUrl', e.target.value)} placeholder="https://..." />
                      </div>
                    )}
                    {round.type === 'Interview' && (
                      <div>
                        <label className="form-label">Interview / Pitch Meeting URL (HTTPS)</label>
                        <input type="url" className="form-input" value={round.meetingUrl || ''} onChange={(e) => updateRound(idx, 'meetingUrl', e.target.value)} placeholder="https://..." />
                      </div>
                    )}

                    <div>
                      <label className="form-label">Round Instructions (Markdown supported)</label>
                      <textarea className="form-input" rows={2} value={round.instructions || ''} onChange={(e) => updateRound(idx, 'instructions', e.target.value)} placeholder="Deliverables, grading focus, or slot notes..." />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case 4:
        return (
          <div className="orin-wizard-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h4 style={{ margin: 0 }}><Zap size={16} /> Theme & Problem Tracks (Optional)</h4>
              <button type="button" onClick={() => addListItem('tracks', { name: '', description: '', image: '' })} className="btn-primary" style={{ padding: '7px 12px', fontSize: 12 }}>+ Add Track</button>
            </div>
            <label className="form-label">Theme Overview (Markdown)</label>
            <textarea name="themeIntro" value={formData.themeIntro} onChange={handleChange} className="form-input" rows={3} placeholder="Overall theme statement..." style={{ marginBottom: 14 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {formData.tracks.map((tr, idx) => (
                <div key={idx} style={{ padding: 14, borderRadius: 12, background: 'var(--bg-light)', border: '1px solid var(--border-light)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input type="text" className="form-input" value={tr.name} onChange={(e) => updateListItem('tracks', idx, 'name', e.target.value)} placeholder="Track Name" />
                    <button type="button" onClick={() => removeListItem('tracks', idx)} style={{ border: 'none', background: 'none', color: '#EF4444', cursor: 'pointer' }}><Trash2 size={16} /></button>
                  </div>
                  <input type="url" className="form-input" value={tr.image || ''} onChange={(e) => updateListItem('tracks', idx, 'image', e.target.value)} placeholder="Track Image URL (optional)" />
                  <textarea className="form-input" rows={2} value={tr.description} onChange={(e) => updateListItem('tracks', idx, 'description', e.target.value)} placeholder="Track description..." />
                </div>
              ))}
            </div>
          </div>
        );

      case 5:
        return (
          <div className="orin-wizard-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h4 style={{ margin: 0 }}><FileText size={16} /> Rules, Format & Guidelines (Optional)</h4>
            <div>
              <label className="form-label">Detailed Rules & Format (Markdown)</label>
              <textarea name="details" value={formData.details} onChange={handleChange} className="form-input" rows={6} placeholder="Code of conduct, judging rules, IP policy..." />
            </div>
            <div>
              <label className="form-label">Submission & Evaluation Guidelines (Markdown)</label>
              <textarea name="assessmentGuidelines" value={formData.assessmentGuidelines} onChange={handleChange} className="form-input" rows={4} placeholder="Expected repository structure, pitch deck slides..." />
            </div>
          </div>
        );

      case 6:
        return (
          <div className="orin-wizard-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h4 style={{ margin: 0 }}><ImageIcon size={16} /> Media Gallery (Optional)</h4>
              <button type="button" onClick={() => addListItem('gallery', { url: '', caption: '' })} className="btn-primary" style={{ padding: '7px 12px', fontSize: 12 }}>+ Add Image</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {formData.gallery.map((g, idx) => (
                <div key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input type="url" className="form-input" value={g.url || ''} onChange={(e) => updateListItem('gallery', idx, 'url', e.target.value)} placeholder="Image HTTPS URL" />
                  <input type="text" className="form-input" value={g.caption || ''} onChange={(e) => updateListItem('gallery', idx, 'caption', e.target.value)} placeholder="Caption (optional)" />
                  <button type="button" onClick={() => removeListItem('gallery', idx)} style={{ border: 'none', background: 'none', color: '#EF4444', cursor: 'pointer' }}><Trash2 size={16} /></button>
                </div>
              ))}
              {formData.gallery.length === 0 && <p style={{ fontSize: 13, color: 'var(--muted-light)', margin: 0 }}>Optional: add past edition photos or branding graphics.</p>}
            </div>
          </div>
        );

      case 7:
        return (
          <div className="orin-wizard-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h4 style={{ margin: 0 }}><Phone size={16} /> Support Contacts (Optional)</h4>
              <button type="button" onClick={() => addListItem('contacts', { name: '', role: '', email: '', phone: '' })} className="btn-primary" style={{ padding: '7px 12px', fontSize: 12 }}>+ Add Contact</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {formData.contacts.map((c, idx) => (
                <div key={idx} style={{ padding: 12, borderRadius: 12, background: 'var(--bg-light)', border: '1px solid var(--border-light)', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 8 }}>
                  <input type="text" className="form-input" value={c.name} onChange={(e) => updateListItem('contacts', idx, 'name', e.target.value)} placeholder="Name" />
                  <input type="text" className="form-input" value={c.role} onChange={(e) => updateListItem('contacts', idx, 'role', e.target.value)} placeholder="Role (e.g. Lead Coordinator)" />
                  <input type="email" className="form-input" value={c.email} onChange={(e) => updateListItem('contacts', idx, 'email', e.target.value)} placeholder="Email" />
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input type="text" className="form-input" value={c.phone} onChange={(e) => updateListItem('contacts', idx, 'phone', e.target.value)} placeholder="Phone" />
                    <button type="button" onClick={() => removeListItem('contacts', idx)} style={{ border: 'none', background: 'none', color: '#EF4444', cursor: 'pointer' }}><Trash2 size={16} /></button>
                  </div>
                </div>
              ))}
              {formData.contacts.length === 0 && <p style={{ fontSize: 13, color: 'var(--muted-light)', margin: 0 }}>Optional: add organizer points of contact.</p>}
            </div>
          </div>
        );

      case 8:
        return (
          <div className="orin-wizard-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h4 style={{ margin: 0 }}><Trophy size={16} /> Rewards & Prizes (Optional)</h4>
              <button type="button" onClick={() => addListItem('rewards', { position: '', prize: '', description: '' })} className="btn-primary" style={{ padding: '7px 12px', fontSize: 12 }}>+ Add Prize Tier</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {formData.rewards.map((r, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1.5fr auto', gap: 8, alignItems: 'center' }}>
                  <input type="text" className="form-input" value={r.position} onChange={(e) => updateListItem('rewards', idx, 'position', e.target.value)} placeholder="1st Place" />
                  <input type="text" className="form-input" value={r.prize} onChange={(e) => updateListItem('rewards', idx, 'prize', e.target.value)} placeholder="₹50,000 + Credits" />
                  <input type="text" className="form-input" value={r.description} onChange={(e) => updateListItem('rewards', idx, 'description', e.target.value)} placeholder="Details (optional)" />
                  <button type="button" onClick={() => removeListItem('rewards', idx)} style={{ border: 'none', background: 'none', color: '#EF4444', cursor: 'pointer' }}><Trash2 size={16} /></button>
                </div>
              ))}
              {formData.rewards.length === 0 && <p style={{ fontSize: 13, color: 'var(--muted-light)', margin: 0 }}>Optional: add cash prizes, trophies, or certificates.</p>}
            </div>
          </div>
        );

      case 9:
        return (
          <div className="orin-wizard-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h4 style={{ margin: 0 }}><Building2 size={16} /> About Host (Optional — pre-filled from profile)</h4>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
              <div>
                <label className="form-label">Hosting College / Organization</label>
                <input type="text" name="hostingCollege" value={formData.hostingCollege} onChange={handleChange} className="form-input" />
              </div>
              <div>
                <label className="form-label">Club / Department</label>
                <input type="text" name="hostDepartment" value={formData.hostDepartment} onChange={handleChange} className="form-input" />
              </div>
            </div>
            <div>
              <label className="form-label">Host Logo URL (HTTPS, Optional)</label>
              <input type="url" name="hostLogo" value={formData.hostLogo} onChange={handleChange} className="form-input" />
            </div>
            <div>
              <label className="form-label">About the Hosting Organization (Markdown)</label>
              <textarea name="aboutHost" value={formData.aboutHost} onChange={handleChange} className="form-input" rows={4} />
            </div>
          </div>
        );

      case 10:
        return (
          <div className="orin-wizard-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h4 style={{ margin: 0 }}><Award size={16} /> Assessments & FAQs (Optional)</h4>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
              <div>
                <label className="form-label">Assessment Type</label>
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 13 }}>FAQs</strong>
              <button type="button" onClick={() => addListItem('faqs', { q: '', a: '' })} style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>+ Add FAQ</button>
            </div>
            {formData.faqs.map((faq, idx) => (
              <div key={idx} style={{ padding: 12, borderRadius: 12, background: 'var(--bg-light)', border: '1px solid var(--border-light)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input type="text" className="form-input" value={faq.q} onChange={(e) => updateListItem('faqs', idx, 'q', e.target.value)} placeholder="Question" />
                  <button type="button" onClick={() => removeListItem('faqs', idx)} style={{ border: 'none', background: 'none', color: '#EF4444', cursor: 'pointer' }}><Trash2 size={16} /></button>
                </div>
                <textarea className="form-input" rows={2} value={faq.a} onChange={(e) => updateListItem('faqs', idx, 'a', e.target.value)} placeholder="Answer (Markdown)" />
              </div>
            ))}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'var(--background)', zIndex: 9999, display: 'flex', flexDirection: 'column' }}>
      <style>{`
        .orin-wizard-card { background: var(--surface); border-radius: 16px; padding: 22px; border: 1px solid var(--border-light); }
        .orin-wizard-card h4 { font-size: 14px; font-weight: 800; margin: 0 0 14px; display: flex; align-items: center; gap: 8px; }
      `}</style>

      {/* Top Header */}
      <div style={{ height: 64, background: 'var(--surface)', borderBottom: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button onClick={() => navigate(isEditMode ? `/organizer/events/${editEventId}` : '/organizer')} style={{ width: 36, height: 36, borderRadius: '50%', border: '1px solid var(--border-light)', background: 'var(--bg-light)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <X size={18} />
          </button>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 800, margin: 0 }}>{isEditMode ? 'Edit Event' : 'Event Creation Wizard'}</h2>
            <span style={{ fontSize: 12, color: 'var(--muted-light)' }}>
              Step {currentPhase + 1} of {PHASES.length}: {phase.label} ({phase.required ? 'Required' : 'Optional — Skippable'})
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {currentPhase >= 3 && currentPhase < PHASES.length - 1 && (
            <button onClick={() => setCurrentPhase(PHASES.length - 1)} style={{ padding: '8px 14px', borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-light)', fontSize: 12, fontWeight: 700, cursor: 'pointer', color: 'var(--text-light)' }}>
              Skip Optional Steps
            </button>
          )}
          <button onClick={() => setShowLivePreview(!showLivePreview)} className="desktop-only" style={{ background: 'var(--bg-light)', color: 'var(--text-light)', border: '1px solid var(--border-light)', borderRadius: 10, padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 700, fontSize: 12 }}>
            {showLivePreview ? <EyeOff size={15} /> : <Eye size={15} />} {showLivePreview ? 'Hide Preview' : 'Live Preview'}
          </button>
        </div>
      </div>

      {/* Phase Pills Bar */}
      <div className="swipe-container" style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border-light)', padding: '10px 20px', display: 'flex', gap: 8, flexShrink: 0 }}>
        {PHASES.map((p, idx) => {
          const active = idx === currentPhase;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setCurrentPhase(idx)}
              style={{
                padding: '7px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
                display: 'flex', alignItems: 'center', gap: 6,
                background: active ? 'var(--primary)' : 'var(--bg-light)',
                color: active ? 'white' : 'var(--text-light)',
                border: `1px solid ${active ? 'var(--primary)' : 'var(--border-light)'}`,
              }}
            >
              <p.icon size={13} /> {idx + 1}. {p.label}
              {!p.required && <span style={{ opacity: 0.7, fontSize: 10 }}>(Opt)</span>}
            </button>
          );
        })}
      </div>

      {/* Split Content */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        <div style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '16px 14px 100px' : '24px 28px 100px', background: 'var(--bg-light)' }}>
          <div style={{ maxWidth: 820, margin: '0 auto' }}>
            {renderPhaseContent()}
          </div>
        </div>

        {showLivePreview && (
          <div style={{ width: '380px', borderLeft: '1px solid var(--border-light)', background: 'var(--surface)', overflowY: 'auto', padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Layout size={18} color="var(--primary)" />
              <strong style={{ fontSize: 14 }}>Live Student Card Preview</strong>
            </div>
            <div style={{ pointerEvents: 'none' }}>
              <EventCard
                event={{
                  id: 'preview',
                  title: formData.title || 'Event Title Preview',
                  category: formData.category,
                  date: formData.date || new Date().toISOString().slice(0, 10),
                  registrationDeadline: formData.registrationDeadline,
                  location: formData.mode === 'Online' ? 'Online' : (formData.location || 'Location TBD'),
                  mode: formData.mode,
                  status: 'Published',
                  registeredCount: 0,
                  description: formData.description || 'Event overview will appear here.',
                  bannerUrl: formData.bannerUrl,
                  isTeamEvent: formData.isTeamEvent,
                }}
              />
            </div>
            <div style={{ marginTop: 18, padding: 14, borderRadius: 12, background: 'var(--bg-light)', border: '1px solid var(--border-light)' }}>
              <strong style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>Configured Rounds ({formData.rounds.length})</strong>
              <ol style={{ paddingLeft: 18, margin: 0, fontSize: 12, color: 'var(--muted-light)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                {formData.rounds.map((r, i) => <li key={i}>{r.name || 'Untitled'} ({r.type})</li>)}
              </ol>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Bar */}
      <div style={{ height: 70, background: 'var(--surface)', borderTop: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px', flexShrink: 0 }}>
        <button
          onClick={() => setCurrentPhase(Math.max(0, currentPhase - 1))}
          disabled={currentPhase === 0}
          style={{ padding: '10px 16px', borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: 'var(--text-light)', fontWeight: 700, cursor: currentPhase === 0 ? 'not-allowed' : 'pointer', opacity: currentPhase === 0 ? 0.5 : 1, display: 'flex', alignItems: 'center', gap: 6 }}
        >
          <ChevronLeft size={16} /> Back
        </button>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={handleSaveDraft}
            disabled={isSaving}
            style={{ padding: '10px 16px', borderRadius: 10, border: '1px solid var(--primary)', background: 'var(--surface)', color: 'var(--primary)', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <Save size={15} /> {isSaving ? 'Saving...' : (isEditMode ? 'Save Changes' : 'Save Draft')}
          </button>

          {currentPhase < PHASES.length - 1 ? (
            <button onClick={() => setCurrentPhase(currentPhase + 1)} className="btn-primary" style={{ padding: '10px 18px', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              Continue <ChevronRight size={16} />
            </button>
          ) : (
            <button onClick={handlePublish} disabled={isSaving} className="btn-primary" style={{ background: '#10B981', padding: '10px 22px', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Check size={16} /> {isSaving ? 'Submitting...' : 'Submit for Approval'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
