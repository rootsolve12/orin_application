import { useState, useEffect, useMemo } from 'react';
import {
  Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, MapPin,
  ExternalLink, Compass, Search, Download
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getUserRegistrations, getEventRegistration, getEventRounds } from '../firebase/firestore';
import { normalizeRounds, toMillis } from '../utils/rounds';
import { useNavigate } from 'react-router-dom';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import { SkeletonList } from '../components/ui/SkeletonLoader';

function toLocalDateStr(input) {
  const ms = toMillis(input);
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function MyEvents() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [registrations, setRegistrations] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(null);
  const [viewMode, setViewMode] = useState('Month');
  const [loading, setLoading] = useState(true);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 900);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 900);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    let active = true;
    const fetchRegs = async () => {
      if (!currentUser) {
        setLoading(false);
        return;
      }
      try {
        const regs = await getUserRegistrations(currentUser.uid);
        const enriched = await Promise.all(
          regs.map(async (event) => {
            const [regDoc, subRounds] = await Promise.all([
              getEventRegistration(event.id, currentUser.uid).catch(() => null),
              getEventRounds(event.id),
            ]);
            return {
              ...event,
              registrationStatus: regDoc?.status || 'Pending',
              normalizedRounds: normalizeRounds(event.rounds, subRounds),
            };
          })
        );
        if (active) setRegistrations(enriched);
      } catch (err) {
        console.error('Error fetching calendar registrations:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchRegs();
    return () => { active = false; };
  }, [currentUser]);

  // Build calendar items strictly from real event dates, registration deadlines, and organizer-defined rounds
  const allActivities = useMemo(() => {
    const list = [];
    registrations.forEach((ev) => {
      const eventStart = toLocalDateStr(ev.date);
      if (eventStart) {
        list.push({
          id: `${ev.id}_start`,
          eventId: ev.id,
          eventTitle: ev.title,
          title: `${ev.title} (Event Day)`,
          type: 'event',
          date: eventStart,
          time: `${ev.startTime || '09:00'} - ${ev.endTime || '17:00'}`,
          color: 'var(--primary)',
          location: ev.location || ev.mode || 'Online',
          stage: ev.registrationStatus,
        });
      }

      const regDeadline = toLocalDateStr(ev.registrationDeadline);
      if (regDeadline && regDeadline !== eventStart) {
        list.push({
          id: `${ev.id}_reg_deadline`,
          eventId: ev.id,
          eventTitle: ev.title,
          title: `${ev.title} — Registration Deadline`,
          type: 'deadline',
          date: regDeadline,
          time: '23:59',
          color: '#F59E0B',
          location: 'ORIN Registration',
          stage: 'Registration',
        });
      }

      ev.normalizedRounds.forEach((round, idx) => {
        const target = toLocalDateStr(round.endDate || round.startDate);
        if (!target) return;
        const color = round.type === 'Submission'
          ? '#F59E0B'
          : round.type === 'Quiz'
            ? '#3B82F6'
            : round.type === 'Interview'
              ? '#EF4444'
              : round.type === 'Results' || round.type === 'Certification'
                ? '#10B981'
                : 'var(--primary)';
        list.push({
          id: `${ev.id}_round_${round.id || idx}`,
          eventId: ev.id,
          eventTitle: ev.title,
          title: `${ev.title} — ${round.name}`,
          type: round.type,
          date: target,
          time: round.endDate ? 'Due' : 'Starts',
          color,
          location: ev.location || ev.mode || 'Online',
          stage: round.name,
        });
      });
    });
    return list;
  }, [registrations]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const days = useMemo(() => {
    if (viewMode === 'Week') {
      const dayOfWeek = currentDate.getDay();
      const sunday = new Date(year, month, currentDate.getDate() - dayOfWeek);
      return Array.from({ length: 7 }).map((_, i) => {
        const d = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i);
        return { num: d.getDate(), isCurrentMonth: d.getMonth() === month, fullDate: d };
      });
    }
    const firstDayIndex = new Date(year, month, 1).getDay();
    const daysInCurrent = new Date(year, month + 1, 0).getDate();
    const daysInPrev = new Date(year, month, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDayIndex; i++) {
      const num = daysInPrev - firstDayIndex + i + 1;
      cells.push({ num, isCurrentMonth: false, fullDate: new Date(year, month - 1, num) });
    }
    for (let i = 1; i <= daysInCurrent; i++) {
      cells.push({ num: i, isCurrentMonth: true, fullDate: new Date(year, month, i) });
    }
    const total = cells.length > 35 ? 42 : 35;
    for (let i = 1; cells.length < total; i++) {
      cells.push({ num: i, isCurrentMonth: false, fullDate: new Date(year, month + 1, i) });
    }
    return cells;
  }, [currentDate, month, viewMode, year]);

  const agendaActivities = useMemo(() => {
    let list = allActivities;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((a) =>
        a.title.toLowerCase().includes(q) || a.eventTitle.toLowerCase().includes(q) || a.stage.toLowerCase().includes(q)
      );
    }
    if (selectedDate) {
      const selStr = toLocalDateStr(selectedDate);
      return list.filter((a) => a.date === selStr);
    }
    return list
      .filter((a) => {
        const d = new Date(a.date);
        if (Number.isNaN(d.getTime())) return false;
        if (viewMode === 'Month') return d.getFullYear() === year && d.getMonth() === month;
        const start = days[0]?.fullDate;
        const end = days[days.length - 1]?.fullDate;
        return start && end && d >= new Date(start.setHours(0, 0, 0, 0)) && d <= new Date(end.setHours(23, 59, 59, 999));
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [allActivities, days, month, searchQuery, selectedDate, viewMode, year]);

  const addToGoogleCalendar = (activity) => {
    const dateStr = activity.date.replace(/-/g, '');
    const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(activity.title)}&dates=${dateStr}T090000Z/${dateStr}T170000Z&details=${encodeURIComponent(`Stage: ${activity.stage}`)}&location=${encodeURIComponent(activity.location)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const exportToICS = () => {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//ORIN Platform//Calendar//EN',
      ...allActivities.flatMap((act) => {
        const dateStr = act.date.replace(/-/g, '');
        return [
          'BEGIN:VEVENT',
          `UID:${act.id}@orin`,
          `DTSTART:${dateStr}T090000Z`,
          `DTEND:${dateStr}T170000Z`,
          `SUMMARY:${act.title}`,
          `LOCATION:${act.location}`,
          'END:VEVENT',
        ];
      }),
      'END:VCALENDAR',
    ];
    const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'orin-calendar.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const todayStr = toLocalDateStr(new Date());

  return (
    <div style={{ maxWidth: 1180, margin: '0 auto', padding: '28px 20px 60px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginBottom: 24 }}>
        <div>
          <h1 className="heading-1" style={{ fontSize: 28, display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}>
            <CalendarIcon size={26} color="var(--primary)" /> Event & Round Calendar
          </h1>
          <p className="text-muted" style={{ margin: '6px 0 0', fontSize: 14 }}>
            Event schedules and organizer-defined round deadlines overlaid by date.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            onClick={exportToICS}
            disabled={allActivities.length === 0}
            style={{ padding: '9px 14px', borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--surface)', color: 'var(--text-light)', fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <Download size={15} /> Export .ics
          </button>
          <div style={{ display: 'flex', borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border-light)' }}>
            {['Month', 'Week'].map((m) => (
              <button
                key={m}
                onClick={() => setViewMode(m)}
                style={{
                  padding: '9px 14px', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 13,
                  background: viewMode === m ? 'var(--primary)' : 'var(--surface)',
                  color: viewMode === m ? 'white' : 'var(--text-light)',
                }}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <SkeletonList count={4} />
      ) : registrations.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No calendar events yet"
          description="Register for competitions to see event dates and round deadlines on your calendar."
          actionLabel="Explore Competitions"
          onAction={() => navigate('/explore')}
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.3fr 1fr', gap: 24, alignItems: 'start' }}>
          {/* Calendar Grid */}
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 20, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>
                {currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
              </h2>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => setCurrentDate(viewMode === 'Month' ? new Date(year, month - 1, 1) : new Date(year, month, currentDate.getDate() - 7))}
                  style={{ width: 34, height: 34, borderRadius: 8, border: '1px solid var(--border-light)', background: 'var(--bg-light)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-light)' }}
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  onClick={() => { const t = new Date(); setCurrentDate(t); setSelectedDate(t); }}
                  style={{ padding: '0 12px', height: 34, borderRadius: 8, border: '1px solid var(--border-light)', background: 'var(--bg-light)', cursor: 'pointer', fontSize: 12, fontWeight: 700, color: 'var(--text-light)' }}
                >
                  Today
                </button>
                <button
                  onClick={() => setCurrentDate(viewMode === 'Month' ? new Date(year, month + 1, 1) : new Date(year, month, currentDate.getDate() + 7))}
                  style={{ width: 34, height: 34, borderRadius: 8, border: '1px solid var(--border-light)', background: 'var(--bg-light)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-light)' }}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, marginBottom: 8, textAlign: 'center', fontSize: 11, fontWeight: 700, color: 'var(--muted-light)' }}>
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w) => <div key={w}>{w}</div>)}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
              {days.map((cell, idx) => {
                const cellStr = toLocalDateStr(cell.fullDate);
                const dayItems = allActivities.filter((a) => a.date === cellStr);
                const isSelected = selectedDate && toLocalDateStr(selectedDate) === cellStr;
                const isToday = cellStr === todayStr;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedDate(isSelected ? null : cell.fullDate)}
                    style={{
                      minHeight: 54, padding: 6, borderRadius: 10, cursor: 'pointer',
                      border: isSelected ? '2px solid var(--primary)' : isToday ? '1.5px solid var(--primary)' : '1px solid var(--border-light)',
                      background: isSelected ? 'var(--primary-light)' : 'var(--bg-light)',
                      opacity: cell.isCurrentMonth ? 1 : 0.45,
                      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between',
                      color: 'var(--text-light)',
                    }}
                  >
                    <span style={{ fontSize: 12, fontWeight: isToday || isSelected ? 800 : 600 }}>{cell.num}</span>
                    {dayItems.length > 0 && (
                      <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', justifyContent: 'center' }}>
                        {dayItems.slice(0, 3).map((item, i) => (
                          <span key={i} style={{ width: 6, height: 6, borderRadius: '50%', background: item.color }} />
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Agenda Side Panel */}
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 20, padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0 }}>
                {selectedDate ? `Due on ${selectedDate.toLocaleDateString()}` : `${viewMode} Schedule`}
              </h3>
              {selectedDate && (
                <button onClick={() => setSelectedDate(null)} style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                  Show all
                </button>
              )}
            </div>

            <div style={{ position: 'relative' }}>
              <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted-light)' }} />
              <input
                type="text"
                className="form-input"
                placeholder="Filter schedule..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ paddingLeft: 36, paddingTop: 9, paddingBottom: 9, fontSize: 13 }}
              />
            </div>

            {agendaActivities.length === 0 ? (
              <EmptyState
                compact
                icon={CalendarIcon}
                title="Nothing due"
                description={selectedDate ? 'No events or round deadlines on this date.' : 'No scheduled milestones in this view.'}
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {agendaActivities.map((act) => (
                  <div
                    key={act.id}
                    style={{
                      padding: 14, borderRadius: 12, background: 'var(--bg-light)',
                      border: '1px solid var(--border-light)', borderLeft: `4px solid ${act.color}`,
                      display: 'flex', flexDirection: 'column', gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted-light)', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={12} /> {act.date} &bull; {act.time}
                      </span>
                      <StatusBadge status={act.type === 'deadline' ? 'Pending' : 'Upcoming'} label={act.stage} />
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800 }}>{act.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted-light)', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <MapPin size={12} /> {act.location}
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                      <button
                        onClick={() => navigate(`/event/${act.eventId}/timeline`)}
                        className="btn-primary"
                        style={{ padding: '6px 12px', fontSize: 12, borderRadius: 8 }}
                      >
                        Open Workspace
                      </button>
                      <button
                        onClick={() => addToGoogleCalendar(act)}
                        style={{ padding: '6px 10px', fontSize: 12, borderRadius: 8, border: '1px solid var(--border-light)', background: 'var(--surface)', color: 'var(--text-light)', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <ExternalLink size={12} /> Google Cal
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
