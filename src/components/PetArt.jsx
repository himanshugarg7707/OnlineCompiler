import { useId } from 'react';

export default function PetArt({ petType, walking = false }) {
  const prefix = useId();
  if (walking || ['rabbit', 'penguin', 'turtle', 'corgi'].includes(petType)) {
    return <PetProfile type={petType} />;
  }
  if (petType === 'fox') {
    return (
      <svg className="pet-svg" viewBox="0 0 80 80" width="68" height="68" aria-hidden="true">
        <defs>
          <linearGradient id={`${prefix}-foxFur`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ea580c" />
            <stop offset="65%" stopColor="#c2410c" />
            <stop offset="100%" stopColor="#9a3412" />
          </linearGradient>
          <linearGradient id={`${prefix}-foxCream`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff7ed" />
            <stop offset="100%" stopColor="#fed7aa" />
          </linearGradient>
        </defs>
        {/* Ground shadow */}
        <ellipse cx="38" cy="73" rx="22" ry="3.5" fill="rgba(0,0,0,0.38)" />
        {/* Fluffy curved tail */}
        <g className="pet-tail">
          <path d="M46 62 C64 60, 74 44, 66 32 C60 36, 56 47, 45 55 Z" fill={`url(#${prefix}-foxFur)`} />
          <path d="M66 32 C70 37, 70 43, 64 46 C61 42, 62 36, 66 32 Z" fill={`url(#${prefix}-foxCream)`} />
        </g>
        <g className="pet-body">
          {/* Hind haunch & seated torso */}
          <ellipse cx="40" cy="57" rx="14" ry="13" fill={`url(#${prefix}-foxFur)`} />
          <path d="M27 42 C25 56, 27 68, 36 69 L42 69 C45 58, 44 45, 38 39 Z" fill={`url(#${prefix}-foxFur)`} />
          {/* Cream chest */}
          <path d="M30 41 C28 50, 29 59, 34 62 C38 59, 39 50, 36 41 Z" fill={`url(#${prefix}-foxCream)`} />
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
            <ellipse cx="33" cy="29" rx="13.5" ry="11.5" fill={`url(#${prefix}-foxFur)`} />
            {/* Cheek fur & muzzle */}
            <path d="M20 31 Q26 40 33 40 Q40 40 46 31 Q39 34 33 34 Q27 34 20 31 Z" fill={`url(#${prefix}-foxCream)`} />
            <path d="M29 33 Q33 39 37 33 Z" fill={`url(#${prefix}-foxCream)`} />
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
          <linearGradient id={`${prefix}-shibaFur`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f59e0b" />
            <stop offset="70%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
          <linearGradient id={`${prefix}-shibaCream`} x1="0" y1="0" x2="0" y2="1">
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
          <ellipse cx="41" cy="57" rx="14" ry="12.5" fill={`url(#${prefix}-shibaFur)`} />
          <path d="M26 42 C24 56, 26 68, 36 69 L44 69 C46 57, 44 45, 38 39 Z" fill={`url(#${prefix}-shibaFur)`} />
          <path d="M29 41 C27 51, 28 60, 34 63 C38 60, 39 50, 36 41 Z" fill={`url(#${prefix}-shibaCream)`} />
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
            <ellipse cx="33" cy="28" rx="14" ry="12" fill={`url(#${prefix}-shibaFur)`} />
            <path d="M21 31 Q27 40 33 40 Q39 40 45 31 Q39 33 33 33 Q27 33 21 31 Z" fill={`url(#${prefix}-shibaCream)`} />
            <ellipse cx="33" cy="34" rx="5.5" ry="4.5" fill={`url(#${prefix}-shibaCream)`} />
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
          <linearGradient id={`${prefix}-mallardHead`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#065f46" />
          </linearGradient>
          <linearGradient id={`${prefix}-mallardBody`} x1="0" y1="0" x2="1" y2="1">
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
          <ellipse cx="41" cy="51" rx="17" ry="12" fill={`url(#${prefix}-mallardBody)`} />
          {/* Chestnut breast */}
          <path d="M25 46 C24 55, 29 61, 36 62 C38 55, 37 46, 31 43 Z" fill="#7c2d12" />
          {/* Wing */}
          <ellipse cx="44" cy="51" rx="11" ry="6.5" fill="#64748b" className="pet-tail" />
          <path d="M40 51 L51 50" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
          {/* Neck + White collar */}
          <rect x="26" y="31" width="10" height="12" rx="5" fill={`url(#${prefix}-mallardHead)`} />
          <path d="M26 40 Q31 42.5 36 40" stroke="#f8fafc" strokeWidth="2.2" fill="none" />
          {/* Head & Bill */}
          <g className="pet-head">
            <circle cx="30" cy="25" r="9.5" fill={`url(#${prefix}-mallardHead)`} />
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
          <linearGradient id={`${prefix}-botMetal`} x1="0" y1="0" x2="1" y2="1">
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
          <rect x="26" y="40" width="28" height="22" rx="7" fill={`url(#${prefix}-botMetal)`} stroke="#94a3b8" strokeWidth="1.2" />
          <circle cx="40" cy="51" r="4.5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
          <circle cx="40" cy="51" r="2" fill="#38bdf8" className="pet-tail" />
          {/* Head */}
          <g className="pet-head">
            <line x1="40" y1="10" x2="40" y2="17" stroke="#94a3b8" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="40" cy="9" r="3" fill="#38bdf8" className="pet-tail" />
            <rect x="23" y="17" width="34" height="22" rx="8" fill={`url(#${prefix}-botMetal)`} stroke="#94a3b8" strokeWidth="1.2" />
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
        <linearGradient id={`${prefix}-catCoat`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="55%" stopColor="#334155" />
          <stop offset="100%" stopColor="#1e293b" />
        </linearGradient>
        <linearGradient id={`${prefix}-catChest`} x1="0" y1="0" x2="0" y2="1">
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
        <ellipse cx="42" cy="57" rx="13.5" ry="13" fill={`url(#${prefix}-catCoat)`} />
        <path d="M27 42 C25 55, 27 68, 36 69 L44 69 C45 57, 43 44, 38 39 Z" fill={`url(#${prefix}-catCoat)`} />
        {/* White tuxedo chest bib */}
        <path d="M30 41 C28 49, 29 58, 34 61 C38 58, 39 49, 36 41 Z" fill={`url(#${prefix}-catChest)`} />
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
          <ellipse cx="33" cy="28" rx="13.5" ry="11.5" fill={`url(#${prefix}-catCoat)`} />
          <ellipse cx="33" cy="33" rx="6" ry="4.5" fill={`url(#${prefix}-catChest)`} />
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

// The side profiles keep the legs separate so each paw can plant and lift in turn.
const QUADRUPEDS = {
  cat: { coat: '#475569', shade: '#25334a', chest: '#e2e8f0', eye: '#86efac', tail: 'M59 51 Q77 44 69 28 Q65 23 63 29', ears: 'M14 33 L13 19 L25 28 L29 18 L33 36Z' },
  fox: { coat: '#d85c24', shade: '#8f3521', chest: '#fff0d6', eye: '#facc74', tail: 'M56 51 Q72 45 77 34 Q77 51 63 57Z', ears: 'M14 33 L11 16 L25 28 L31 16 L35 36Z' },
  dog: { coat: '#cf8734', shade: '#a95c25', chest: '#ffedcc', eye: '#261b15', tail: 'M58 50 Q73 45 69 37 Q66 32 62 36 Q59 41 65 42', ears: 'M15 33 L15 19 Q22 21 25 28 L31 19 Q36 25 34 36Z' },
  rabbit: { coat: '#b89b85', shade: '#846b60', chest: '#f3e3d5', eye: '#31241e', tail: 'M58 51 Q68 40 72 47 Q74 55 63 58Z', ears: 'M18 34 Q9 26 13 13 Q16 9 21 22 L23 28 Q22 8 29 8 Q34 10 30 29 L29 34Z' },
  corgi: { coat: '#de934c', shade: '#ab662d', chest: '#fff2e0', eye: '#261b15', tail: 'M60 52 Q71 41 73 46 Q74 52 63 57Z', ears: 'M14 35 Q10 14 16 15 Q22 16 26 29 Q29 12 34 15 Q39 20 34 36Z' },
};

function PetProfile({ type }) {
  const quadruped = QUADRUPEDS[type];
  return (
    <svg className="pet-svg pet-profile" viewBox="0 0 80 80" width="68" height="68" aria-hidden="true">
      <ellipse className="pet-shadow" cx="40" cy="73" rx="26" ry="3" fill="#101827" opacity=".36" />
      {quadruped ? <WalkingMammal type={type} colors={quadruped} /> : <WalkingOther type={type} />}
    </svg>
  );
}

function WalkingMammal({ type, colors: { coat, shade, chest, eye, tail, ears } }) {
  const short = type === 'rabbit' || type === 'corgi';
  const shoulder = short ? 56 : 51;
  return (
    <g className="pet-profile-body">
      <path className="pet-tail" d={tail} fill={type === 'fox' || short ? coat : 'none'} stroke={type === 'rabbit' ? chest : coat} strokeWidth={type === 'fox' ? 3 : 5} strokeLinecap="round" />
      {type === 'fox' && <path d="M73 39 L77 34 Q77 45 71 49Z" fill={chest} />}
      <ProfileLeg x={29} y={shoulder} color={shade} far />
      <ProfileLeg x={57} y={shoulder} color={shade} far rear />
      <ellipse cx="43" cy={short ? 54 : 50} rx={type === 'rabbit' ? 19 : 23} ry="12" fill={coat} />
      <path d="M23 45 Q31 41 36 49 Q35 58 28 62 Q22 59 21 50Z" fill={chest} />
      <ProfileLeg x={24} y={shoulder} color={coat} />
      <ProfileLeg x={53} y={shoulder} color={coat} rear />
      <g className="pet-head">
        <path d={ears} fill={shade} />
        <ellipse cx="24" cy="39" rx="12" ry="12" fill={coat} />
        <path d="M13 39 Q19 38 24 44 Q23 49 16 49 Q10 47 8 43Z" fill={chest} />
        <ellipse className="pet-profile-eye" cx="19" cy="36" rx="2.4" ry="2.6" fill={eye} />
        <circle cx="18.5" cy="35.3" r=".65" fill="#fff" />
        <ellipse cx="9.5" cy="42" rx="2.3" ry="1.65" fill="#302323" />
      </g>
    </g>
  );
}

function ProfileLeg({ x, y, color, far = false, rear = false }) {
  return (
    <g className={`pet-gait-leg ${far !== rear ? 'alternate' : ''}`} style={{ transformOrigin: `${x}px ${y}px` }}>
      <path d={`M${x} ${y} q${rear ? 5 : 1} 6 0 15 L${x - 3} 69`} stroke={color} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </g>
  );
}

function WalkingOther({ type }) {
  if (type === 'turtle') {
    return (
      <g className="pet-profile-body">
        <ProfileLeg x={27} y={59} color="#536f46" />
        <ProfileLeg x={57} y={59} color="#536f46" rear />
        <path d="M19 60 Q19 35 40 34 Q61 33 66 60Z" fill="#85834b" stroke="#5c6040" strokeWidth="2" />
        <path d="M25 48 L35 42 L46 44 L53 39 M35 42 L33 58 M46 44 L50 58 M53 46 L62 51" stroke="#c9b971" strokeWidth="1.7" fill="none" />
        <path d="M18 60 H67" stroke="#d5b875" strokeWidth="4" strokeLinecap="round" />
        <g className="pet-head">
          <path d="M23 59 Q15 60 11 55 Q6 52 9 47 Q14 43 19 47 L28 55Z" fill="#839b64" />
          <circle className="pet-profile-eye" cx="13" cy="49" r="1.7" fill="#22311d" />
        </g>
      </g>
    );
  }

  const penguin = type === 'penguin';
  const duck = type === 'duck';
  const coat = penguin ? '#263f57' : duck ? '#475569' : '#64748b';
  const foot = penguin || duck ? '#ed9a44' : '#a6b9cd';
  return (
    <g className="pet-profile-body">
      <ProfileLeg x={32} y={59} color={foot} />
      <ProfileLeg x={46} y={59} color={foot} rear />
      <ellipse cx="40" cy="51" rx={penguin ? 15 : 19} ry="16" fill={coat} />
      <ellipse cx="34" cy="52" rx="9" ry="13" fill={duck ? '#944c36' : '#e4edf3'} />
      <path className="pet-tail" d="M43 43 Q54 41 55 51 Q52 63 42 59Z" fill={penguin ? '#345571' : coat} />
      <g className="pet-head">
        {type === 'bot' ? (
          <>
            <path d="M42 19 L47 12" stroke="#a6b9cd" strokeWidth="2" />
            <circle cx="48" cy="11" r="2.5" fill="#67e8f9" />
            <rect x="22" y="18" width="31" height="23" rx="7" fill={coat} />
            <rect x="24" y="22" width="21" height="13" rx="4" fill="#101c2c" />
            <path className="pet-profile-eye" d="M29 29 H31 M38 29 H40" stroke="#67e8f9" strokeWidth="3" strokeLinecap="round" />
          </>
        ) : (
          <>
            <ellipse cx="32" cy="33" rx="12" ry="12" fill={penguin ? coat : '#146b52'} />
            {penguin && <ellipse cx="28" cy="36" rx="7" ry="8" fill="#e4edf3" />}
            <path d="M23 34 Q14 35 13 39 Q18 41 23 38Z" fill="#f0af45" />
            <circle className="pet-profile-eye" cx="27" cy="32" r="2" fill="#101c2c" />
          </>
        )}
      </g>
    </g>
  );
}
