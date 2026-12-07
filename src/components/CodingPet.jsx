import { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { Sparkles, Plus, Copy, Trash2, Code2, X, Check, CornerDownLeft, Heart } from 'lucide-react';
import './CodingPet.css';

const SNIPPETS_STORAGE_KEY = 'fullcode_pet_snippets_v1';
const PET_POS_STORAGE_KEY = 'fullcode_pet_pos_v1';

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
  cat: { label: 'Shorthair Cat' },
  fox: { label: 'Red Fox' },
  dog: { label: 'Shiba Inu' },
  duck: { label: 'Mallard Duck' },
  bot: { label: 'Desktop Bot' },
};

const TYPING_ACTIONS = ['paw-tap', 'tail-swish', 'head-tilt', 'ear-perk'];

const CLICK_REACTIONS = [
  { anim: 'pounce', text: 'Good to see you.' },
  { anim: 'stretch', text: 'I am here.' },
  { anim: 'nod', text: 'Double tap for snippets.' },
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
  const maxY = Math.max(12, window.innerHeight - 116);
  return {
    x: Math.min(Math.max(12, x), maxX),
    y: Math.min(Math.max(12, y), maxY),
  };
}

function loadInitialPos() {
  try {
    const raw = localStorage.getItem(PET_POS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
        return clampPos(parsed.x, parsed.y);
      }
    }
  } catch {}
  if (typeof window !== 'undefined') {
    return clampPos(window.innerWidth - 112, window.innerHeight - 124);
  }
  return { x: 800, y: 500 };
}

function PetSvg({ petType }) {
  if (petType === 'fox') {
    return (
      <svg className="pet-svg" viewBox="0 0 80 80" width="68" height="68" aria-hidden="true">
        <defs>
          <linearGradient id="foxFur" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ea580c" />
            <stop offset="65%" stopColor="#c2410c" />
            <stop offset="100%" stopColor="#9a3412" />
          </linearGradient>
          <linearGradient id="foxCream" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff7ed" />
            <stop offset="100%" stopColor="#fed7aa" />
          </linearGradient>
        </defs>
        {/* Ground shadow */}
        <ellipse cx="38" cy="73" rx="22" ry="3.5" fill="rgba(0,0,0,0.38)" />
        {/* Fluffy curved tail */}
        <g className="pet-tail">
          <path d="M46 62 C64 60, 74 44, 66 32 C60 36, 56 47, 45 55 Z" fill="url(#foxFur)" />
          <path d="M66 32 C70 37, 70 43, 64 46 C61 42, 62 36, 66 32 Z" fill="url(#foxCream)" />
        </g>
        <g className="pet-body">
          {/* Hind haunch & seated torso */}
          <ellipse cx="40" cy="57" rx="14" ry="13" fill="url(#foxFur)" />
          <path d="M27 42 C25 56, 27 68, 36 69 L42 69 C45 58, 44 45, 38 39 Z" fill="url(#foxFur)" />
          {/* Cream chest */}
          <path d="M30 41 C28 50, 29 59, 34 62 C38 59, 39 50, 36 41 Z" fill="url(#foxCream)" />
          {/* Front legs & dark paws */}
          <rect x="29" y="54" width="4.5" height="16" rx="2.2" fill="#c2410c" className="pet-leg-left" />
          <rect x="36" y="54" width="4.5" height="16" rx="2.2" fill="#c2410c" className="pet-leg-right" />
          <ellipse cx="31.2" cy="70.5" rx="3" ry="1.8" fill="#1c1917" />
          <ellipse cx="38.2" cy="70.5" rx="3" ry="1.8" fill="#1c1917" />
          {/* Head */}
          <g className="pet-head">
            <polygon points="22,25 18,9 30,19" fill="#9a3412" className="pet-ear-left" />
            <polygon points="21,22 19,12 27,19" fill="#292524" className="pet-ear-left" />
            <polygon points="44,25 48,9 36,19" fill="#9a3412" className="pet-ear-right" />
            <polygon points="45,22 47,12 39,19" fill="#292524" className="pet-ear-right" />
            <ellipse cx="33" cy="29" rx="13.5" ry="11.5" fill="url(#foxFur)" />
            {/* Cheek fur & muzzle */}
            <path d="M20 31 Q26 40 33 40 Q40 40 46 31 Q39 34 33 34 Q27 34 20 31 Z" fill="url(#foxCream)" />
            <path d="M29 33 Q33 39 37 33 Z" fill="url(#foxCream)" />
            {/* Eyes */}
            <ellipse cx="27.5" cy="27.5" rx="2.2" ry="2.5" fill="#1c1917" />
            <ellipse cx="38.5" cy="27.5" rx="2.2" ry="2.5" fill="#1c1917" />
            <circle cx="28.1" cy="26.7" r="0.8" fill="#ffffff" />
            <circle cx="39.1" cy="26.7" r="0.8" fill="#ffffff" />
            {/* Nose */}
            <ellipse cx="33" cy="34.5" rx="2.2" ry="1.6" fill="#0c0a09" />
          </g>
        </g>
      </svg>
    );
  }

  if (petType === 'dog') {
    return (
      <svg className="pet-svg" viewBox="0 0 80 80" width="68" height="68" aria-hidden="true">
        <defs>
          <linearGradient id="shibaFur" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f59e0b" />
            <stop offset="70%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
          <linearGradient id="shibaCream" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fffbeb" />
            <stop offset="100%" stopColor="#fde68a" />
          </linearGradient>
        </defs>
        <ellipse cx="38" cy="73" rx="22" ry="3.5" fill="rgba(0,0,0,0.38)" />
        {/* Curled Shiba tail */}
        <g className="pet-tail">
          <path d="M49 58 C62 56, 66 41, 56 38 C50 37, 48 45, 53 48" stroke="#d97706" strokeWidth="7" fill="none" strokeLinecap="round" />
          <path d="M55 39 C51 40, 50 45, 53 47" stroke="#fef3c7" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        </g>
        <g className="pet-body">
          <ellipse cx="41" cy="57" rx="14" ry="12.5" fill="url(#shibaFur)" />
          <path d="M26 42 C24 56, 26 68, 36 69 L44 69 C46 57, 44 45, 38 39 Z" fill="url(#shibaFur)" />
          <path d="M29 41 C27 51, 28 60, 34 63 C38 60, 39 50, 36 41 Z" fill="url(#shibaCream)" />
          <rect x="28.5" y="54" width="5" height="16" rx="2.5" fill="#d97706" className="pet-leg-left" />
          <rect x="36" y="54" width="5" height="16" rx="2.5" fill="#d97706" className="pet-leg-right" />
          <ellipse cx="31" cy="70.5" rx="3.2" ry="2" fill="#fef3c7" />
          <ellipse cx="38.5" cy="70.5" rx="3.2" ry="2" fill="#fef3c7" />
          {/* Collar */}
          <path d="M26 40 Q34 44 42 40" stroke="#ef4444" strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="34" cy="43" r="2.2" fill="#fbbf24" />
          <g className="pet-head">
            <polygon points="21,23 19,10 29,18" fill="#b45309" className="pet-ear-left" />
            <polygon points="22,21 21,13 27,18" fill="#fde68a" className="pet-ear-left" />
            <polygon points="45,23 47,10 37,18" fill="#b45309" className="pet-ear-right" />
            <polygon points="44,21 45,13 39,18" fill="#fde68a" className="pet-ear-right" />
            <ellipse cx="33" cy="28" rx="14" ry="12" fill="url(#shibaFur)" />
            <path d="M21 31 Q27 40 33 40 Q39 40 45 31 Q39 33 33 33 Q27 33 21 31 Z" fill="url(#shibaCream)" />
            <ellipse cx="33" cy="34" rx="5.5" ry="4.5" fill="url(#shibaCream)" />
            <circle cx="27.5" cy="26" r="2.2" fill="#1c1917" />
            <circle cx="38.5" cy="26" r="2.2" fill="#1c1917" />
            <circle cx="28.2" cy="25.2" r="0.75" fill="#ffffff" />
            <circle cx="39.2" cy="25.2" r="0.75" fill="#ffffff" />
            <ellipse cx="33" cy="32.5" rx="2.4" ry="1.7" fill="#1c1917" />
            <path d="M30.5 35.5 Q33 37.5 35.5 35.5" stroke="#1c1917" strokeWidth="1.2" fill="none" strokeLinecap="round" />
          </g>
        </g>
      </svg>
    );
  }

  if (petType === 'duck') {
    return (
      <svg className="pet-svg" viewBox="0 0 80 80" width="68" height="68" aria-hidden="true">
        <defs>
          <linearGradient id="mallardHead" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#065f46" />
          </linearGradient>
          <linearGradient id="mallardBody" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
        </defs>
        <ellipse cx="40" cy="73" rx="20" ry="3.5" fill="rgba(0,0,0,0.38)" />
        {/* Legs */}
        <g className="pet-leg-left">
          <line x1="34" y1="59" x2="33" y2="70" stroke="#ea580c" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M28 71 L35 71 L32 69 Z" fill="#ea580c" />
        </g>
        <g className="pet-leg-right">
          <line x1="44" y1="59" x2="45" y2="70" stroke="#ea580c" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M40 71 L47 71 L44 69 Z" fill="#ea580c" />
        </g>
        <g className="pet-body">
          {/* Tail feathers */}
          <path d="M52 50 L66 43 L60 54 Z" fill="#334155" className="pet-tail" />
          {/* Body */}
          <ellipse cx="41" cy="51" rx="17" ry="12" fill="url(#mallardBody)" />
          {/* Chestnut breast */}
          <path d="M25 46 C24 55, 29 61, 36 62 C38 55, 37 46, 31 43 Z" fill="#7c2d12" />
          {/* Wing */}
          <ellipse cx="44" cy="51" rx="11" ry="6.5" fill="#64748b" className="pet-tail" />
          <path d="M40 51 L51 50" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
          {/* Neck + White collar */}
          <rect x="26" y="31" width="10" height="12" rx="5" fill="url(#mallardHead)" />
          <path d="M26 40 Q31 42.5 36 40" stroke="#f8fafc" strokeWidth="2.2" fill="none" />
          {/* Head & Bill */}
          <g className="pet-head">
            <circle cx="30" cy="25" r="9.5" fill="url(#mallardHead)" />
            <path d="M21 24 Q11 25 12 28.5 Q16 30.5 22 28 Z" fill="#eab308" />
            <circle cx="27.5" cy="23.5" r="2" fill="#0f172a" />
            <circle cx="28" cy="22.8" r="0.7" fill="#ffffff" />
          </g>
        </g>
      </svg>
    );
  }

  if (petType === 'bot') {
    return (
      <svg className="pet-svg" viewBox="0 0 80 80" width="68" height="68" aria-hidden="true">
        <defs>
          <linearGradient id="botMetal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="50%" stopColor="#334155" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
        </defs>
        <ellipse cx="40" cy="73" rx="19" ry="3.5" fill="rgba(0,0,0,0.38)" />
        <g className="pet-body">
          {/* Legs */}
          <rect x="30" y="60" width="6" height="10" rx="2.5" fill="#475569" className="pet-leg-left" />
          <rect x="44" y="60" width="6" height="10" rx="2.5" fill="#475569" className="pet-leg-right" />
          <rect x="28" y="68" width="10" height="4" rx="2" fill="#1e293b" />
          <rect x="42" y="68" width="10" height="4" rx="2" fill="#1e293b" />
          {/* Arms */}
          <rect x="19" y="42" width="6" height="14" rx="3" fill="#475569" className="pet-ear-left" />
          <rect x="55" y="42" width="6" height="14" rx="3" fill="#475569" className="pet-ear-right" />
          {/* Torso */}
          <rect x="26" y="40" width="28" height="22" rx="7" fill="url(#botMetal)" stroke="#94a3b8" strokeWidth="1.2" />
          <circle cx="40" cy="51" r="4.5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
          <circle cx="40" cy="51" r="2" fill="#38bdf8" className="pet-tail" />
          {/* Head */}
          <g className="pet-head">
            <line x1="40" y1="10" x2="40" y2="17" stroke="#94a3b8" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="40" cy="9" r="3" fill="#38bdf8" className="pet-tail" />
            <rect x="23" y="17" width="34" height="22" rx="8" fill="url(#botMetal)" stroke="#94a3b8" strokeWidth="1.2" />
            <rect x="27" y="22" width="26" height="12" rx="4.5" fill="#090d16" />
            <ellipse cx="34" cy="28" rx="2.6" ry="3" fill="#38bdf8" />
            <ellipse cx="46" cy="28" rx="2.6" ry="3" fill="#38bdf8" />
            <circle cx="34.8" cy="27" r="0.9" fill="#e0f2fe" />
            <circle cx="46.8" cy="27" r="0.9" fill="#e0f2fe" />
          </g>
        </g>
      </svg>
    );
  }

  // Default: Realistic Shorthair Cat (sitting full-body silhouette)
  return (
    <svg className="pet-svg" viewBox="0 0 80 80" width="68" height="68" aria-hidden="true">
      <defs>
        <linearGradient id="catCoat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="55%" stopColor="#334155" />
          <stop offset="100%" stopColor="#1e293b" />
        </linearGradient>
        <linearGradient id="catChest" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
      </defs>
      {/* Ground shadow */}
      <ellipse cx="38" cy="73" rx="21" ry="3.5" fill="rgba(0,0,0,0.4)" />
      {/* Articulated curved tail */}
      <g className="pet-tail">
        <path d="M48 63 C63 62, 69 49, 63 38 C60 33, 55 35, 57 41" stroke="#334155" strokeWidth="5.5" fill="none" strokeLinecap="round" />
        <path d="M57 40 C56 37, 59 35, 61 37" stroke="#f1f5f9" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      </g>
      <g className="pet-body">
        {/* Seated body & haunch */}
        <ellipse cx="42" cy="57" rx="13.5" ry="13" fill="url(#catCoat)" />
        <path d="M27 42 C25 55, 27 68, 36 69 L44 69 C45 57, 43 44, 38 39 Z" fill="url(#catCoat)" />
        {/* White tuxedo chest bib */}
        <path d="M30 41 C28 49, 29 58, 34 61 C38 58, 39 49, 36 41 Z" fill="url(#catChest)" />
        {/* Front legs & paws */}
        <rect x="29" y="54" width="4.5" height="15.5" rx="2.2" fill="#334155" className="pet-leg-left" />
        <rect x="36" y="54" width="4.5" height="15.5" rx="2.2" fill="#334155" className="pet-leg-right" />
        <ellipse cx="31.2" cy="70.5" rx="3" ry="1.9" fill="#f1f5f9" />
        <ellipse cx="38.2" cy="70.5" rx="3" ry="1.9" fill="#f1f5f9" />
        {/* Head */}
        <g className="pet-head">
          {/* Pointed ears with inner pink */}
          <polygon points="21,23 19,9 29,18" fill="#1e293b" className="pet-ear-left" />
          <polygon points="22,21 21,12 27,18" fill="#fda4af" opacity="0.65" className="pet-ear-left" />
          <polygon points="45,23 47,9 37,18" fill="#1e293b" className="pet-ear-right" />
          <polygon points="44,21 45,12 39,18" fill="#fda4af" opacity="0.65" className="pet-ear-right" />
          {/* Cranium & cheeks */}
          <ellipse cx="33" cy="28" rx="13.5" ry="11.5" fill="url(#catCoat)" />
          <ellipse cx="33" cy="33" rx="6" ry="4.5" fill="url(#catChest)" />
          {/* Expressive amber/green eyes with pupils & catchlight */}
          <ellipse cx="27.5" cy="26.5" rx="2.7" ry="2.8" fill="#34d399" />
          <ellipse cx="38.5" cy="26.5" rx="2.7" ry="2.8" fill="#34d399" />
          <ellipse cx="27.5" cy="26.5" rx="1.2" ry="2.2" fill="#0f172a" />
          <ellipse cx="38.5" cy="26.5" rx="1.2" ry="2.2" fill="#0f172a" />
          <circle cx="28.3" cy="25.5" r="0.8" fill="#ffffff" />
          <circle cx="39.3" cy="25.5" r="0.8" fill="#ffffff" />
          {/* Nose & mouth */}
          <polygon points="33,31 31.3,33 34.7,33" fill="#fb7185" />
          <path d="M30 34.5 Q31.5 36 33 34 Q34.5 36 36 34.5" stroke="#334155" strokeWidth="1.1" fill="none" strokeLinecap="round" />
          {/* Whiskers */}
          <line x1="17" y1="30" x2="25" y2="31" stroke="#cbd5e1" strokeWidth="0.8" opacity="0.7" />
          <line x1="16" y1="33" x2="25" y2="33" stroke="#cbd5e1" strokeWidth="0.8" opacity="0.7" />
          <line x1="41" y1="31" x2="49" y2="30" stroke="#cbd5e1" strokeWidth="0.8" opacity="0.7" />
          <line x1="41" y1="33" x2="50" y2="33" stroke="#cbd5e1" strokeWidth="0.8" opacity="0.7" />
        </g>
      </g>
    </svg>
  );
}

export default function CodingPet() {
  const { state, showToast } = useApp();
  const petConfig = state.config?.codingPet || { enabled: true, petType: 'cat', name: 'Byte' };
  const isEnabled = petConfig.enabled !== false;
  const petType = PET_META[petConfig.petType] ? petConfig.petType : 'cat';
  const petName = (petConfig.name || 'Byte').trim() || 'Byte';

  const [pos, setPos] = useState(loadInitialPos);
  const [isDragging, setIsDragging] = useState(false);
  const [isWalking, setIsWalking] = useState(false);
  const [facing, setFacing] = useState(1);
  const [isTyping, setIsTyping] = useState(false);
  const [actionIdx, setActionIdx] = useState(0);
  const [reaction, setReaction] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [snippets, setSnippets] = useState(loadPetSnippets);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCode, setNewCode] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const idleTimerRef = useRef(null);
  const reactionTimerRef = useRef(null);
  const tapTimerRef = useRef(null);
  const walkTimerRef = useRef(null);
  const walkEndRef = useRef(null);
  const walkingRef = useRef(false);
  const dragStateRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: false });
  const wrapRef = useRef(null);

  // Persist snippets
  useEffect(() => {
    try {
      localStorage.setItem(SNIPPETS_STORAGE_KEY, JSON.stringify(snippets));
    } catch {}
  }, [snippets]);

  // Keep pet inside viewport on resize
  useEffect(() => {
    const onResize = () => setPos((p) => clampPos(p.x, p.y));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Wander in short, irregular walks. Pause during a drag or while the snippet pocket is open.
  useEffect(() => {
    if (!isEnabled || drawerOpen) return undefined;
    let cancelled = false;
    const schedule = () => {
      walkTimerRef.current = window.setTimeout(() => {
        if (cancelled) return;
        if (dragStateRef.current.active) {
          schedule();
          return;
        }
        const dx = (Math.random() < 0.5 ? -1 : 1) * (55 + Math.random() * 105);
        const dy = (Math.random() - 0.5) * 76;
        walkingRef.current = true;
        setIsWalking(true);
        setPos((current) => {
          const next = clampPos(current.x + dx, current.y + dy);
          setFacing(next.x >= current.x ? 1 : -1);
          return next;
        });
        walkEndRef.current = window.setTimeout(() => {
          walkingRef.current = false;
          setIsWalking(false);
          schedule();
        }, 1900);
      }, 3600 + Math.random() * 4200);
    };
    schedule();
    return () => {
      cancelled = true;
      window.clearTimeout(walkTimerRef.current);
      window.clearTimeout(walkEndRef.current);
      walkingRef.current = false;
      setIsWalking(false);
    };
  }, [isEnabled, drawerOpen]);

  // Typing activity: perform in-place actions ONLY while typing, stop completely when idle
  useEffect(() => {
    if (!isEnabled) return;

    const handleTyping = () => {
      setIsTyping((wasTyping) => {
        if (!wasTyping) {
          setActionIdx((prev) => (prev + 1) % TYPING_ACTIONS.length);
        }
        return true;
      });

      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        setIsTyping(false);
      }, 1000);
    };

    window.addEventListener('fullcode-typing-activity', handleTyping);
    return () => {
      window.removeEventListener('fullcode-typing-activity', handleTyping);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [isEnabled]);

  // Close snippet pocket on outside click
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

  // Dragging handlers
  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    window.clearTimeout(walkEndRef.current);
    walkingRef.current = false;
    setIsWalking(false);
    const visibleRect = wrapRef.current?.getBoundingClientRect();
    const visiblePos = visibleRect ? clampPos(visibleRect.left, visibleRect.top) : pos;
    setPos(visiblePos);
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: visiblePos.x,
      origY: visiblePos.y,
      moved: false,
    };

    const onMove = (ev) => {
      const dx = ev.clientX - dragStateRef.current.startX;
      const dy = ev.clientY - dragStateRef.current.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        dragStateRef.current.moved = true;
        setIsDragging(true);
      }
      if (dragStateRef.current.moved) {
        setFacing(dx >= 0 ? 1 : -1);
        setPos(clampPos(dragStateRef.current.origX + dx, dragStateRef.current.origY + dy));
      }
    };

    const onUp = (ev) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (dragStateRef.current.moved) {
        const dx = ev.clientX - dragStateRef.current.startX;
        const dy = ev.clientY - dragStateRef.current.startY;
        const finalPos = clampPos(dragStateRef.current.origX + dx, dragStateRef.current.origY + dy);
        setPos(finalPos);
        try {
          localStorage.setItem(PET_POS_STORAGE_KEY, JSON.stringify(finalPos));
        } catch {}
        setTimeout(() => setIsDragging(false), 30);
      }
      dragStateRef.current.active = false;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const triggerReaction = useCallback(() => {
    const pick = CLICK_REACTIONS[Math.floor(Math.random() * CLICK_REACTIONS.length)];
    setReaction(pick);
    if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = setTimeout(() => setReaction(null), 2000);
  }, []);

  // Single tap -> interact only; Double tap -> open/close Snippet Pocket
  const handlePetClick = () => {
    if (dragStateRef.current.moved || isDragging) return;
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
    tapTimerRef.current = setTimeout(() => {
      tapTimerRef.current = null;
      triggerReaction();
    }, 320);
  };

  const handlePetDoubleClick = () => {
    if (dragStateRef.current.moved || isDragging) return;
    if (tapTimerRef.current) {
      clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
    }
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
    showToast(`${petName} saved "${item.title}"!`);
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
    showToast(`Inserted "${snip.title}" into editor`);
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

  if (!isEnabled) return null;

  const currentAction = isTyping ? TYPING_ACTIONS[actionIdx] : 'idle';
  const openBelow = typeof window !== 'undefined' && pos.y < 360;
  const openRight = typeof window !== 'undefined' && pos.x < 320;

  return (
    <div
      className={`coding-pet-anchor ${openBelow ? 'pop-below' : 'pop-above'} ${openRight ? 'align-left' : 'align-right'} ${isDragging ? 'dragging' : ''} ${isWalking ? 'walking' : ''}`}
      style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      ref={wrapRef}
    >
      {/* Speech Bubble Reaction */}
      {reaction && (
        <div className="coding-pet-bubble" role="status">
          <span>{reaction.text}</span>
        </div>
      )}

      {/* Snippet Pocket Popover (opened on Double Tap) */}
      {drawerOpen && (
        <div className="coding-pet-pocket" role="dialog" aria-label={`${petName}'s Snippet Pocket`}>
          <div className="pet-pocket-header">
            <div className="pet-pocket-title">
              <Heart size={20} aria-hidden="true" />
              <div>
                <strong>{petName}'s Pocket</strong>
                <span className="pet-pocket-sub">{snippets.length} stored snippet{snippets.length === 1 ? '' : 's'}</span>
              </div>
            </div>
            <div className="pet-pocket-header-actions">
              <button type="button" className="pet-mini-btn" onClick={triggerReaction} title="Interact">
                <Heart size={13} />
              </button>
              <button type="button" className="pet-mini-btn" onClick={() => setDrawerOpen(false)} title="Close">
                <X size={13} />
              </button>
            </div>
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
        className={`coding-pet-avatar ${isDragging ? 'dragging' : ''} ${isWalking ? 'walking' : ''} ${isTyping ? `typing action-${currentAction}` : ''} ${reaction ? `react-${reaction.anim}` : ''}`}
        onPointerDown={handlePointerDown}
        onClick={handlePetClick}
        onDoubleClick={handlePetDoubleClick}
        title={`${petName} (${PET_META[petType].label}) · Drag to move · Tap to interact · Double-tap for snippets`}
        aria-label={`Coding Pet ${petName}`}
      >
        <span className="pet-facing" style={{ '--pet-facing': facing }}><PetSvg petType={petType} /></span>
      </button>
    </div>
  );
}
