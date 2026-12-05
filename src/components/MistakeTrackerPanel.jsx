import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import {
  getMistakes,
  reviewMistake,
  deleteMistake,
  getMiniDrillForMistake,
} from '../services/mistakeTrackerService';
import { getVerifiedUserId } from '../services/authService';
import { Brain, CheckCircle2, RotateCcw, Play, Trash2, Clock } from 'lucide-react';

export default function MistakeTrackerPanel() {
  const { state, dispatch, handleAddFile, showToast } = useApp();
  const userId = state.activeUser?.id || getVerifiedUserId() || 'guest';
  const [mistakes, setMistakes] = useState(() => getMistakes(userId));

  useEffect(() => {
    const reload = () => setMistakes(getMistakes(userId));
    reload();
    window.addEventListener('fullcode-mistakes-updated', reload);
    return () => window.removeEventListener('fullcode-mistakes-updated', reload);
  }, [userId]);

  const now = Date.now();
  const dueCount = mistakes.filter((m) => !m.mastered && (m.nextReviewAt || 0) <= now).length;

  const handleLaunchDrill = (mistake) => {
    const drill = getMiniDrillForMistake(mistake);
    handleAddFile?.(drill.filename, drill.code);
    showToast?.(`Loaded mini-drill: ${drill.title} — fix the bug and click Run!`);
  };

  const handleReview = (id, quality) => {
    setMistakes(reviewMistake(userId, id, quality));
  };

  const handleDelete = (id) => {
    setMistakes(deleteMistake(userId, id));
  };

  return (
    <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px', color: 'var(--text-primary)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Brain size={16} color="var(--accent-cyan, #4cd7f6)" />
          <strong style={{ fontSize: '13px' }}>Spaced-Repetition Mistake Tracker</strong>
          <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '999px', background: 'rgba(76,215,246,0.14)', color: 'var(--accent-cyan, #4cd7f6)' }}>
            {dueCount} Due Now
          </span>
        </div>
        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
          Auto-logs compiler & runtime errors into SM-2 review drills
        </span>
      </div>

      {mistakes.length === 0 ? (
        <div style={{ padding: '24px', textAlign: 'center', border: '1px dashed var(--border-primary)', borderRadius: '10px', color: 'var(--text-muted)', fontSize: '12px' }}>
          No mistakes logged yet! Whenever you hit a compiler or runtime error, it will appear here with a targeted fix-the-bug mini-drill.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {mistakes.map((m) => {
            const isDue = !m.mastered && (m.nextReviewAt || 0) <= now;
            return (
              <div
                key={m.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: 'var(--bg-tertiary, #171f33)',
                  border: `1px solid ${isDue ? 'rgba(245, 158, 11, 0.45)' : 'var(--border-primary)'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontWeight: 700, fontSize: '12.5px' }}>{m.topic}</span>
                    <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '4px', background: 'rgba(255,255,255,0.08)' }}>{m.language}</span>
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>×{m.count}</span>
                    {m.mastered ? (
                      <span style={{ fontSize: '10px', color: '#4edea3', fontWeight: 700 }}>Mastered</span>
                    ) : isDue ? (
                      <span style={{ fontSize: '10px', color: '#fbbf24', fontWeight: 700 }}>Due for Drill</span>
                    ) : (
                      <span style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <Clock size={10} /> Next in {m.intervalDays || 1}d
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => handleLaunchDrill(m)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '5px', border: '1px solid rgba(76,215,246,0.4)', background: 'rgba(76,215,246,0.14)', color: '#4cd7f6', fontSize: '11px', fontWeight: 600, cursor: 'pointer' }}
                    >
                      <Play size={11} /> Practice Drill
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(m.id, 1)}
                      title="Review again soon"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '3px 7px', borderRadius: '5px', border: '1px solid var(--border-primary)', background: 'transparent', color: 'var(--text-secondary)', fontSize: '11px', cursor: 'pointer' }}
                    >
                      <RotateCcw size={11} /> Again
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(m.id, 5)}
                      title="Mark understood / mastered"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '3px 7px', borderRadius: '5px', border: '1px solid rgba(78,222,163,0.4)', background: 'rgba(78,222,163,0.12)', color: '#4edea3', fontSize: '11px', cursor: 'pointer' }}
                    >
                      <CheckCircle2 size={11} /> Got It
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(m.id)}
                      title="Remove"
                      style={{ padding: '3px 5px', borderRadius: '5px', border: 'none', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer' }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                <pre style={{ margin: 0, fontSize: '11px', color: '#ffb4ab', whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono)' }}>
                  {m.errorSummary}
                </pre>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
