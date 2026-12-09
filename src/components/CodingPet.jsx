import { useState, useEffect, useRef, useCallback, useEffectEvent } from 'react';
import { useApp } from '../context/AppContext';
import { Sparkles, Plus, Copy, Trash2, Code2, X, Check, CornerDownLeft, Heart, Play, Terminal } from 'lucide-react';
import PetArt from './PetArt';
import { createPetId, getPetName, getPetPreferences, PET_TYPES, petPositionKey } from '../services/petPreferences';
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

const TYPING_ACTIONS = ['paw-tap', 'tail-swish', 'head-tilt', 'ear-perk'];

const CLICK_REACTIONS = [
  { anim: 'pounce', text: 'Good to see you.' },
  { anim: 'stretch', text: 'I am here.' },
  { anim: 'nod', text: 'Double-click to open my pocket.' },
  { anim: 'shake', text: 'Taking a closer look.' },
  { anim: 'perk', text: 'Ready when you are.' },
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

function clampPos(x, y) {
  if (typeof window === 'undefined') return { x: 20, y: 20 };
  const maxX = Math.max(12, window.innerWidth - 100);
  const maxY = Math.max(66, window.innerHeight - 116);
  return {
    x: Math.min(Math.max(12, x), maxX),
    y: Math.min(Math.max(66, y), maxY),
  };
}

function loadInitialPos(id, index) {
  try {
    const raw = localStorage.getItem(petPositionKey(id));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
        return clampPos(parsed.x, parsed.y);
      }
    }
  } catch {}
  if (typeof window !== 'undefined') {
    const columns = Math.max(1, Math.floor((window.innerWidth - 25) / 90));
    return clampPos(window.innerWidth - 112 - (index % columns) * 90, window.innerHeight - 124 - Math.floor(index / columns) * 86);
  }
  return { x: 800, y: 500 };
}

export default function CodingPet() {
  const { state } = useApp();
  const preferences = getPetPreferences(state.config?.codingPet);
  const [snippets, setSnippets] = useState(loadPetSnippets);
  const [openPetId, setOpenPetId] = useState(null);
  const visiblePets = preferences.pets.filter((pet) => pet.visible);

  useEffect(() => {
    if (state.incognitoMode) return;
    try {
      localStorage.setItem(SNIPPETS_STORAGE_KEY, JSON.stringify(snippets));
    } catch {}
  }, [snippets, state.incognitoMode]);

  if (!preferences.enabled) return null;

  return visiblePets.map((pet, index) => (
    <PetCompanion
      key={pet.id}
      pet={pet}
      index={index}
      preferences={preferences}
      isLead={index === 0}
      snippets={snippets}
      setSnippets={setSnippets}
      drawerOpen={openPetId === pet.id}
      setDrawerOpen={(open) => setOpenPetId(open ? pet.id : null)}
    />
  ));
}

function PetCompanion({ pet, index, preferences, isLead, snippets, setSnippets, drawerOpen, setDrawerOpen }) {
  const { state, dispatch, showToast, handleRunCode, handleSendMessage } = useApp();
  const petType = pet.type;
  const petName = getPetName(pet);
  const { label, speed, cadence } = PET_TYPES[petType];
  const { movement, typingReactions, runReactions } = preferences;
  const [home, setHome] = useState(() => loadInitialPos(pet.id, index));
  const [pos, setPos] = useState(home);
  const [isDragging, setIsDragging] = useState(false);
  const [walkDuration, setWalkDuration] = useState(0);
  const [facing, setFacing] = useState(1);
  const [isTyping, setIsTyping] = useState(false);
  const [actionIdx, setActionIdx] = useState(0);
  const [reaction, setReaction] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCode, setNewCode] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const isWalking = walkDuration > 0;
  const reducedMotion = useRef(window.matchMedia('(prefers-reduced-motion: reduce)'));
  const restingRef = useRef(false);
  const reactionTimer = useRef(null);
  const copyTimer = useRef(null);
  const dragRef = useRef(null);
  const draggedRef = useRef(false);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);
  const pocketRef = useRef(null);
  const lastRunStatus = useRef(state.executionStatus);
  const closePocket = useEffectEvent(() => setDrawerOpen(false));

  const stopWalking = () => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return pos;
    const visible = clampPos(rect.left, rect.top);
    setWalkDuration(0);
    setPos(visible);
    return visible;
  };

  useEffect(() => {
    const onResize = () => {
      const rect = wrapRef.current?.getBoundingClientRect();
      if (rect) setPos(clampPos(rect.left, rect.top));
      setWalkDuration(0);
      setHome((current) => clampPos(current.x, current.y));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (movement === 'still' || drawerOpen || isDragging) return;
    let timer;
    const schedule = () => {
      const rest = movement === 'quiet' ? 16000 : 5200;
      timer = window.setTimeout(() => {
        if (document.hidden || reducedMotion.current.matches || dragRef.current || restingRef.current) {
          schedule();
          return;
        }

        const rect = wrapRef.current?.getBoundingClientRect();
        if (!rect) return;
        const origin = clampPos(rect.left, rect.top);
        const distance = 30 + Math.random() * 66;
        const direction = Math.random() < 0.5 ? -1 : 1;
        const leash = 105;
        const targetX = Math.min(home.x + leash, Math.max(home.x - leash, origin.x + distance * direction));
        const target = clampPos(targetX, origin.y);
        const walkDistance = Math.abs(target.x - origin.x);
        if (walkDistance < 15) {
          schedule();
          return;
        }

        const duration = Math.round(180 + (walkDistance / speed) * 1000);
        setFacing(target.x < origin.x ? 1 : -1);
        setWalkDuration(duration);
        setPos(target);
        timer = window.setTimeout(() => {
          setWalkDuration(0);
          schedule();
        }, duration);
      }, rest + Math.random() * 6500 + index * 450);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [drawerOpen, home, index, isDragging, movement, speed]);

  useEffect(() => {
    if (!typingReactions || movement === 'still') return;
    let idleTimer;
    const onTyping = () => {
      if (!idleTimer) setActionIdx((previous) => (previous + 1) % TYPING_ACTIONS.length);
      setIsTyping(true);
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        idleTimer = undefined;
        setIsTyping(false);
      }, 950);
    };
    window.addEventListener('fullcode-typing-activity', onTyping);
    return () => {
      window.clearTimeout(idleTimer);
      window.removeEventListener('fullcode-typing-activity', onTyping);
    };
  }, [movement, typingReactions]);

  useEffect(() => {
    if (!drawerOpen) return;
    pocketRef.current?.querySelector('button')?.focus();
    const onOutside = (event) => {
      if (!wrapRef.current?.contains(event.target)) closePocket();
    };
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closePocket();
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [drawerOpen]);

  const announce = useCallback((nextReaction) => {
    setReaction(nextReaction);
    window.clearTimeout(reactionTimer.current);
    reactionTimer.current = window.setTimeout(() => setReaction(null), nextReaction.duration ?? 2400);
  }, []);

  useEffect(() => {
    const status = state.executionStatus;
    const previous = lastRunStatus.current;
    lastRunStatus.current = status;
    if (!isLead || !runReactions || previous === status || drawerOpen) return;
    if (status !== 'success' && status !== 'error') return;
    const timer = window.setTimeout(() => {
      announce(status === 'success'
        ? { anim: 'pounce', text: 'Run completed!' }
        : { anim: 'nod', text: 'Run failed. Open my pocket for help.', duration: 4400 });
    }, 100);
    return () => window.clearTimeout(timer);
  }, [announce, drawerOpen, isLead, runReactions, state.executionStatus]);

  useEffect(() => () => {
    window.clearTimeout(reactionTimer.current);
    window.clearTimeout(copyTimer.current);
  }, []);

  const handlePointerDown = (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const visible = stopWalking();
    event.currentTarget.setPointerCapture(event.pointerId);
    draggedRef.current = false;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: visible,
    };
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!draggedRef.current && Math.hypot(dx, dy) < 5) return;
    draggedRef.current = true;
    setIsDragging(true);
    if (drawerOpen) setDrawerOpen(false);
    if (Math.abs(dx) > 5) setFacing(dx < 0 ? 1 : -1);
    drag.position = clampPos(drag.origin.x + dx, drag.origin.y + dy);
    setPos(drag.position);
  };

  const finishDrag = (event) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);
    if (!drag.position) return;
    setHome(drag.position);
    if (state.incognitoMode) return;
    try {
      localStorage.setItem(petPositionKey(pet.id), JSON.stringify(drag.position));
    } catch {}
  };

  const triggerReaction = () => announce(CLICK_REACTIONS[Math.floor(Math.random() * CLICK_REACTIONS.length)]);

  const togglePocket = () => {
    stopWalking();
    setReaction(null);
    setDrawerOpen(!drawerOpen);
  };

  const askAssistant = () => {
    setDrawerOpen(false);
    dispatch({ type: 'SET_SIDEBAR', payload: true });
    const prompt = canExplainError ? 'Explain the latest run error.' : 'Explain my code.';
    handleSendMessage(prompt, canExplainError ? 'error' : 'code');
  };

  const runCode = () => {
    setDrawerOpen(false);
    handleRunCode();
  };

  const viewOutput = () => {
    setDrawerOpen(false);
    dispatch({ type: 'SET_TERMINAL_HIDDEN', payload: false });
    dispatch({ type: 'SET_TERMINAL_TAB', payload: 'output' });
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
      id: `pet-snip-${createPetId()}`,
      title: `${activeFile?.name || 'Snippet'} (${state.selectedCode?.trim() ? 'Selection' : 'File'})`,
      language: lang.toLowerCase(),
      code: codeToSave,
    };
    setSnippets((prev) => [item, ...prev]);
    triggerReaction();
    showToast(`${petName} saved "${item.title}"!`);
  };

  const handleAddManualSnippet = (e) => {
    e.preventDefault();
    if (!newTitle.trim() || !newCode.trim()) return;
    const lang = state.detectedLanguage?.name?.toLowerCase() || 'code';
    const item = {
      id: `pet-snip-${createPetId()}`,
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
    const detail = { code: snip.code, inserted: false };
    window.dispatchEvent(new CustomEvent('fullcode-insert-snippet', { detail }));
    if (!detail.inserted) {
      showToast('Open an editable code file before inserting a snippet.');
      return;
    }
    setDrawerOpen(false);
    announce({ anim: 'nod', text: 'Snippet inserted.' });
  };

  const handleCopySnippet = async (snip) => {
    try {
      await navigator.clipboard.writeText(snip.code);
      setCopiedId(snip.id);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopiedId(null), 1500);
    } catch {}
  };

  const handleDeleteSnippet = (id) => {
    setSnippets((prev) => prev.filter((s) => s.id !== id));
  };

  const typing = typingReactions && isTyping && !isWalking && !isDragging;
  const currentAction = TYPING_ACTIONS[actionIdx];
  const viewHeight = window.innerHeight;
  const openBelow = pos.y - 8 < viewHeight - pos.y - 98;
  const pocketWidth = Math.min(320, window.innerWidth - 24);
  const pocketLeft = Math.max(12, Math.min(pos.x + 45 - pocketWidth / 2, window.innerWidth - pocketWidth - 12));
  const pocketHeight = Math.max(110, (openBelow ? viewHeight - pos.y - 98 : pos.y - 8) - 12);
  const runPending = ['running', 'compiling'].includes(state.executionStatus);
  const activeFile = state.files?.find((file) => file.id === state.activeFileId);
  const canUseCode = Boolean(activeFile?.content?.trim() && !activeFile.name?.endsWith('.ipynb'));
  const canExplainError = state.executionStatus === 'error' && Boolean(state.stderr || state.compileOutput)
    && (!state.lastRunFileId || state.lastRunFileId === activeFile?.id);

  return (
    <div
      className={`coding-pet-anchor ${openBelow ? 'pop-below' : 'pop-above'} ${isWalking ? 'walking' : ''} ${drawerOpen ? 'pocket-open' : ''} ${movement === 'still' ? 'motion-still' : ''}`}
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        '--pet-walk-time': `${walkDuration}ms`,
        '--pet-cadence': `${cadence}ms`,
        '--pet-pocket-left': `${pocketLeft - pos.x}px`,
        '--pet-pocket-height': `${pocketHeight}px`,
      }}
      ref={wrapRef}
      onPointerEnter={() => {
        restingRef.current = true;
        if (isWalking && !dragRef.current) stopWalking();
      }}
      onPointerLeave={() => { restingRef.current = false; }}
    >
      {/* Speech Bubble Reaction */}
      {reaction && !drawerOpen && !isDragging && (
        <div className="coding-pet-bubble" role="status">
          <span>{reaction.text}</span>
        </div>
      )}

      {/* Snippet Pocket Popover (opened on Double Tap) */}
      {drawerOpen && (
        <div className="coding-pet-pocket" role="dialog" aria-label={`${petName}'s Pocket`} ref={pocketRef}>
          <div className="pet-pocket-header">
            <div className="pet-pocket-title">
              <Heart size={20} aria-hidden="true" />
              <div>
                <strong>{petName}'s Pocket</strong>
                <span className="pet-pocket-sub">{snippets.length} stored snippet{snippets.length === 1 ? '' : 's'}</span>
              </div>
            </div>
            <div className="pet-pocket-header-actions">
              <button type="button" className="pet-mini-btn" onClick={() => { setDrawerOpen(false); buttonRef.current?.focus(); }} title="Close pocket" aria-label="Close pocket">
                <X size={13} />
              </button>
            </div>
          </div>

          <div className="pet-pocket-actions pet-helper-actions" aria-label="Coding tools">
            <button type="button" className="pet-save-btn" onClick={runCode} disabled={!canUseCode || runPending}>
              <Play size={12} /> Run code
            </button>
            <button type="button" className="pet-save-btn" onClick={viewOutput}>
              <Terminal size={12} /> Show output
            </button>
            <button
              type="button"
              className="pet-save-btn"
              onClick={askAssistant}
              disabled={!canUseCode || state.chatTyping}
            >
              <Sparkles size={12} /> {canExplainError ? 'Explain error' : 'Explain code'}
            </button>
          </div>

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
                placeholder="Snippet title"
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

          <div className="pet-snippets-list">
            {snippets.length === 0 ? (
              <div className="pet-empty-msg">
                <Code2 size={18} />
                <span>No snippets yet. Double-tap {petName} anytime to store code!</span>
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

      {/* Full-Shape Draggable Pet (No Circle Container) */}
      <button
        type="button"
        className={`coding-pet-avatar ${isDragging ? 'dragging' : ''} ${isWalking ? 'walking' : ''} ${typing ? `typing action-${currentAction}` : ''} ${!isWalking && !typing && !reaction ? 'resting' : ''} ${reaction ? `react-${reaction.anim}` : ''}`}
        data-pet-type={petType}
        ref={buttonRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={finishDrag}
        onClick={(event) => {
          if (event.detail === 0) togglePocket();
          else if (!draggedRef.current && event.detail === 1) triggerReaction();
        }}
        onDoubleClick={() => { if (!draggedRef.current) togglePocket(); }}
        title={`${petName} (${label}) · Drag to move · Click to interact · Double-click or press Enter for the pocket`}
        aria-label={`Coding Pet ${petName}`}
        aria-haspopup="dialog"
        aria-expanded={drawerOpen}
      >
        <span className="pet-facing" style={{ '--pet-facing': facing }}>
          <PetArt petType={petType} walking={isWalking} />
        </span>
      </button>
    </div>
  );
}
