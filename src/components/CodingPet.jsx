import { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { Sparkles, Plus, Copy, Trash2, Code2, X, Check, CornerDownLeft, Heart } from 'lucide-react';
import './CodingPet.css';

const SNIPPETS_STORAGE_KEY = 'fullcode_pet_snippets_v1';

const DEFAULT_PET_SNIPPETS = [
  {
    id: 'pet-snip-1',
    title: 'Java Fast Scanner',
    language: 'java',
    code: 'Scanner sc = new Scanner(System.in);\nint n = sc.nextInt();',
  },
  {
    id: 'pet-snip-2',
    title: 'Python Frequency Map',
    language: 'python',
    code: 'from collections import Counter\nfreq = Counter(arr)\nprint(freq)',
  },
];

const PET_META = {
  cat: { label: 'Pixel Cat', emoji: '🐱', color: '#38bdf8' },
  fox: { label: 'Cyber Fox', emoji: '🦊', color: '#fb923c' },
  dog: { label: 'Shiba Dog', emoji: '🐶', color: '#fbbf24' },
  duck: { label: 'Astro Duck', emoji: '🦆', color: '#34d399' },
  bot: { label: 'Mini Bot', emoji: '🤖', color: '#a78bfa' },
};

const TYPING_ACTIVITIES = ['trot', 'bounce', 'wag', 'groove'];

const CLICK_REACTIONS = [
  { anim: 'jump', text: 'Purr-fect code! 🐾' },
  { anim: 'spin', text: 'Zero bugs today! ✨' },
  { anim: 'heart', text: 'Love that logic! 💙' },
  { anim: 'flip', text: 'Ready to ship! 🚀' },
  { anim: 'wave', text: 'High five! 🖐️' },
  { anim: 'sparkle', text: 'Snippets tucked safe! 📦' },
];

function loadPetSnippets() {
  try {
    const raw = localStorage.getItem(SNIPPETS_STORAGE_KEY);
    if (!raw) return DEFAULT_PET_SNIPPETS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_PET_SNIPPETS;
  } catch {
    return DEFAULT_PET_SNIPPETS;
  }
}

function PetSvg({ petType }) {
  if (petType === 'fox') {
    return (
      <svg className="pet-svg" viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <g className="pet-tail">
          <path d="M44 42 C57 38, 60 24, 52 20 C48 25, 46 33, 42 38 Z" fill="#f97316" />
          <path d="M52 20 C56 22, 57 26, 53 29 C50 26, 50 23, 52 20 Z" fill="#fff7ed" />
        </g>
        <g className="pet-body">
          <ellipse cx="32" cy="40" rx="14" ry="11" fill="#fb923c" />
          <ellipse cx="30" cy="43" rx="8" ry="6" fill="#ffedd5" />
          <polygon points="20,24 16,10 27,18" fill="#ea580c" className="pet-ear-left" />
          <polygon points="44,24 48,10 37,18" fill="#ea580c" className="pet-ear-right" />
          <circle cx="32" cy="25" r="12" fill="#fb923c" />
          <path d="M22 27 Q32 35 42 27 Q37 36 32 36 Q27 36 22 27 Z" fill="#fff7ed" />
          <circle cx="27" cy="24" r="2.1" fill="#0f172a" className="pet-eye" />
          <circle cx="37" cy="24" r="2.1" fill="#0f172a" className="pet-eye" />
          <circle cx="32" cy="29" r="2" fill="#0f172a" />
        </g>
        <rect x="22" y="48" width="5" height="7" rx="2.5" fill="#ea580c" className="pet-leg-left" />
        <rect x="37" y="48" width="5" height="7" rx="2.5" fill="#ea580c" className="pet-leg-right" />
      </svg>
    );
  }

  if (petType === 'dog') {
    return (
      <svg className="pet-svg" viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <g className="pet-tail">
          <path d="M44 39 Q56 28 50 22 Q45 26 42 35 Z" fill="#f59e0b" />
        </g>
        <g className="pet-body">
          <ellipse cx="32" cy="40" rx="14" ry="11" fill="#fbbf24" />
          <ellipse cx="31" cy="43" rx="8" ry="6" fill="#fef3c7" />
          <ellipse cx="20" cy="24" rx="4.5" ry="8" transform="rotate(15 20 24)" fill="#d97706" className="pet-ear-left" />
          <ellipse cx="44" cy="24" rx="4.5" ry="8" transform="rotate(-15 44 24)" fill="#d97706" className="pet-ear-right" />
          <circle cx="32" cy="25" r="12" fill="#fbbf24" />
          <ellipse cx="32" cy="29" rx="7" ry="5" fill="#fef3c7" />
          <circle cx="27" cy="23" r="2.2" fill="#0f172a" className="pet-eye" />
          <circle cx="37" cy="23" r="2.2" fill="#0f172a" className="pet-eye" />
          <ellipse cx="32" cy="27.5" rx="2.5" ry="1.8" fill="#0f172a" />
          <path d="M30 31 Q32 35 34 31" fill="#fb7185" />
        </g>
        <rect x="22" y="48" width="5" height="7" rx="2.5" fill="#d97706" className="pet-leg-left" />
        <rect x="37" y="48" width="5" height="7" rx="2.5" fill="#d97706" className="pet-leg-right" />
      </svg>
    );
  }

  if (petType === 'duck') {
    return (
      <svg className="pet-svg" viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <g className="pet-body">
          <ellipse cx="33" cy="41" rx="14" ry="11" fill="#fde047" />
          <ellipse cx="38" cy="41" rx="8" ry="5" fill="#facc15" className="pet-tail" />
          <circle cx="29" cy="24" r="11" fill="#fef08a" />
          <path d="M17 24 Q10 25 16 29 Q21 29 22 25 Z" fill="#f97316" />
          <circle cx="26" cy="22" r="2.1" fill="#0f172a" className="pet-eye" />
          <path d="M26 13 Q30 9 33 14" stroke="#facc15" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </g>
        <rect x="25" y="50" width="4" height="6" rx="2" fill="#f97316" className="pet-leg-left" />
        <rect x="35" y="50" width="4" height="6" rx="2" fill="#f97316" className="pet-leg-right" />
      </svg>
    );
  }

  if (petType === 'bot') {
    return (
      <svg className="pet-svg" viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <g className="pet-body">
          <line x1="32" y1="8" x2="32" y2="15" stroke="#a78bfa" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="32" cy="7" r="3" fill="#38bdf8" className="pet-tail" />
          <rect x="18" y="15" width="28" height="21" rx="7" fill="#334155" stroke="#a78bfa" strokeWidth="2" />
          <rect x="22" y="20" width="20" height="10" rx="4" fill="#0f172a" />
          <circle cx="27" cy="25" r="2.3" fill="#38bdf8" className="pet-eye" />
          <circle cx="37" cy="25" r="2.3" fill="#38bdf8" className="pet-eye" />
          <rect x="21" y="38" width="22" height="13" rx="5" fill="#475569" stroke="#a78bfa" strokeWidth="1.5" />
          <circle cx="32" cy="44" r="3" fill="#38bdf8" opacity="0.8" />
        </g>
        <rect x="24" y="51" width="5" height="5" rx="2" fill="#64748b" className="pet-leg-left" />
        <rect x="35" y="51" width="5" height="5" rx="2" fill="#64748b" className="pet-leg-right" />
      </svg>
    );
  }

  // Default: Pixel Cat
  return (
    <svg className="pet-svg" viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
      <g className="pet-tail">
        <path d="M44 42 Q56 34 52 22" stroke="#7dd3fc" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      </g>
      <g className="pet-body">
        <ellipse cx="32" cy="41" rx="13" ry="10.5" fill="#38bdf8" />
        <ellipse cx="32" cy="43" rx="7.5" ry="6" fill="#e0f2fe" />
        <polygon points="20,23 17,11 27,18" fill="#0284c7" className="pet-ear-left" />
        <polygon points="44,23 47,11 37,18" fill="#0284c7" className="pet-ear-right" />
        <circle cx="32" cy="25" r="12" fill="#38bdf8" />
        <circle cx="27" cy="24" r="2.1" fill="#0f172a" className="pet-eye" />
        <circle cx="37" cy="24" r="2.1" fill="#0f172a" className="pet-eye" />
        <polygon points="32,27 30,29 34,29" fill="#fb7185" />
        <path d="M29 30 Q32 32.5 35 30" stroke="#0f172a" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      </g>
      <rect x="23" y="49" width="4.5" height="6.5" rx="2.2" fill="#0284c7" className="pet-leg-left" />
      <rect x="36.5" y="49" width="4.5" height="6.5" rx="2.2" fill="#0284c7" className="pet-leg-right" />
    </svg>
  );
}

export default function CodingPet() {
  const { state, dispatch, showToast } = useApp();
  const petConfig = state.config?.codingPet || { enabled: true, petType: 'cat', name: 'Byte' };
  const isEnabled = petConfig.enabled !== false;
  const petType = PET_META[petConfig.petType] ? petConfig.petType : 'cat';
  const petName = (petConfig.name || 'Byte').trim() || 'Byte';

  const [isTyping, setIsTyping] = useState(false);
  const [activityIdx, setActivityIdx] = useState(0);
  const [walkStep, setWalkStep] = useState(0);
  const [reaction, setReaction] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [snippets, setSnippets] = useState(loadPetSnippets);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCode, setNewCode] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const idleTimerRef = useRef(null);
  const reactionTimerRef = useRef(null);
  const wrapRef = useRef(null);

  // Persist snippets
  useEffect(() => {
    try {
      localStorage.setItem(SNIPPETS_STORAGE_KEY, JSON.stringify(snippets));
    } catch {}
  }, [snippets]);

  // Listen to typing activity — active only while typing, completely still when stopped
  useEffect(() => {
    if (!isEnabled) return;

    const handleTyping = () => {
      setIsTyping((wasTyping) => {
        if (!wasTyping) {
          setActivityIdx((prev) => (prev + 1) % TYPING_ACTIVITIES.length);
        }
        return true;
      });
      setWalkStep((prev) => (prev + 1) % 8);

      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        setIsTyping(false);
      }, 1100);
    };

    window.addEventListener('fullcode-typing-activity', handleTyping);
    return () => {
      window.removeEventListener('fullcode-typing-activity', handleTyping);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [isEnabled]);

  // Close drawer on outside click
  useEffect(() => {
    if (!drawerOpen) return;
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setDrawerOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [drawerOpen]);

  const triggerReaction = useCallback(() => {
    const pick = CLICK_REACTIONS[Math.floor(Math.random() * CLICK_REACTIONS.length)];
    setReaction(pick);
    if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = setTimeout(() => setReaction(null), 2000);
  }, []);

  const handlePetClick = () => {
    triggerReaction();
    setDrawerOpen((prev) => !prev);
  };

  const handleSaveCurrentCode = () => {
    const activeFile = state.files?.find((f) => f.id === state.activeFileId) || state.files?.[0];
    const codeToSave = (state.selectedCode && state.selectedCode.trim()) || activeFile?.content || '';
    if (!codeToSave.trim()) {
      showToast('Write or select some code first to store in your pet!');
      return;
    }
    const lang = state.detectedLanguage?.name || activeFile?.language?.name || 'Code';
    const item = {
      id: `pet-snip-${Date.now()}`,
      title: `${activeFile?.name || 'Snippet'} (${state.selectedCode?.trim() ? 'Selection' : 'File'})`,
      language: lang.toLowerCase(),
      code: codeToSave,
    };
    setSnippets((prev) => [item, ...prev]);
    triggerReaction();
    showToast(`${petName} saved "${item.title}"! 🐾`);
  };

  const handleAddManualSnippet = (e) => {
    e.preventDefault();
    if (!newTitle.trim() || !newCode.trim()) return;
    const lang = state.detectedLanguage?.name?.toLowerCase() || 'code';
    const item = {
      id: `pet-snip-${Date.now()}`,
      title: newTitle.trim(),
      language: lang,
      code: newCode,
    };
    setSnippets((prev) => [item, ...prev]);
    setNewTitle('');
    setNewCode('');
    setShowAddForm(false);
    triggerReaction();
  };

  const handleInsertSnippet = (snip) => {
    window.dispatchEvent(new CustomEvent('fullcode-insert-snippet', { detail: { code: snip.code } }));
    triggerReaction();
    showToast(`Inserted "${snip.title}" into editor ✨`);
  };

  const handleCopySnippet = async (snip) => {
    try {
      await navigator.clipboard.writeText(snip.code);
      setCopiedId(snip.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {}
  };

  const handleDeleteSnippet = (id) => {
    setSnippets((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSwitchPetType = (nextType) => {
    dispatch({
      type: 'UPDATE_CONFIG',
      payload: {
        codingPet: {
          ...petConfig,
          enabled: true,
          petType: nextType,
        },
      },
    });
    triggerReaction();
  };

  if (!isEnabled) return null;

  const currentActivity = isTyping ? TYPING_ACTIVITIES[activityIdx] : 'idle';
  // Gentle back-and-forth step while typing; returns/stays still when stopped
  const walkX = isTyping ? Math.sin((walkStep / 7) * Math.PI * 2) * 14 : 0;

  return (
    <div className="coding-pet-anchor" ref={wrapRef}>
      {/* Speech Bubble Reaction */}
      {reaction && (
        <div className="coding-pet-bubble" role="status">
          <span>{reaction.text}</span>
        </div>
      )}

      {/* Snippet Pocket Popover */}
      {drawerOpen && (
        <div className="coding-pet-pocket" role="dialog" aria-label={`${petName}'s Snippet Pocket`}>
          <div className="pet-pocket-header">
            <div className="pet-pocket-title">
              <span>{PET_META[petType].emoji}</span>
              <div>
                <strong>{petName}'s Pocket</strong>
                <span className="pet-pocket-sub">{snippets.length} stored snippet{snippets.length === 1 ? '' : 's'}</span>
              </div>
            </div>
            <div className="pet-pocket-header-actions">
              <button type="button" className="pet-mini-btn" onClick={triggerReaction} title="Pet me for a reaction!">
                <Heart size={13} />
              </button>
              <button type="button" className="pet-mini-btn" onClick={() => setDrawerOpen(false)} title="Close">
                <X size={13} />
              </button>
            </div>
          </div>

          {/* Quick Character Switcher */}
          <div className="pet-type-strip">
            {Object.entries(PET_META).map(([key, meta]) => (
              <button
                key={key}
                type="button"
                className={`pet-type-pill ${petType === key ? 'active' : ''}`}
                onClick={() => handleSwitchPetType(key)}
                title={meta.label}
              >
                {meta.emoji}
              </button>
            ))}
          </div>

          {/* Save Actions */}
          <div className="pet-pocket-actions">
            <button type="button" className="pet-save-btn primary" onClick={handleSaveCurrentCode}>
              <Sparkles size={12} />
              <span>Save Selection / File</span>
            </button>
            <button type="button" className="pet-save-btn" onClick={() => setShowAddForm((p) => !p)}>
              <Plus size={12} />
              <span>New</span>
            </button>
          </div>

          {showAddForm && (
            <form className="pet-add-form" onSubmit={handleAddManualSnippet}>
              <input
                type="text"
                className="pet-input"
                placeholder="Snippet title (e.g. Binary Search)"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
              <textarea
                className="pet-textarea"
                rows={3}
                placeholder="Paste code snippet..."
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
              />
              <button type="submit" className="pet-save-btn primary">Save Snippet</button>
            </form>
          )}

          {/* Stored Snippets List */}
          <div className="pet-snippets-list">
            {snippets.length === 0 ? (
              <div className="pet-empty-msg">
                <Code2 size={18} />
                <span>No snippets yet. Save your favorite code here!</span>
              </div>
            ) : (
              snippets.map((snip) => (
                <div key={snip.id} className="pet-snippet-card">
                  <div className="pet-snippet-top">
                    <span className="pet-snippet-title">{snip.title}</span>
                    <span className="pet-snippet-lang">{snip.language}</span>
                  </div>
                  <pre className="pet-snippet-preview">{snip.code}</pre>
                  <div className="pet-snippet-btns">
                    <button type="button" className="pet-snip-btn insert" onClick={() => handleInsertSnippet(snip)}>
                      <CornerDownLeft size={11} />
                      <span>Insert</span>
                    </button>
                    <button type="button" className="pet-snip-btn" onClick={() => handleCopySnippet(snip)}>
                      {copiedId === snip.id ? <Check size={11} /> : <Copy size={11} />}
                      <span>{copiedId === snip.id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button type="button" className="pet-snip-btn danger" onClick={() => handleDeleteSnippet(snip.id)} title="Delete">
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Interactive Animated Pet Button */}
      <button
        type="button"
        className={`coding-pet-avatar ${isTyping ? `typing activity-${currentActivity}` : 'idle'} ${reaction ? `react-${reaction.anim}` : ''}`}
        style={{ transform: `translateX(${walkX.toFixed(1)}px)` }}
        onClick={handlePetClick}
        title={`${petName} (${PET_META[petType].label}) — ${isTyping ? 'Typing with you!' : 'Resting still'} · Click for reactions & snippets`}
        aria-label={`Coding Pet ${petName}`}
      >
        {isTyping && <span className="pet-typing-spark" aria-hidden="true">✦</span>}
        <PetSvg petType={petType} />
      </button>
    </div>
  );
}
