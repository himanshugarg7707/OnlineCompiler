import { useId } from 'react';
import './LuciaLogo.css';

export default function LuciaLogo({ size = 28 }) {
  const gradient = useId();
  return <svg className="lucia-logo" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <defs><linearGradient id={gradient} x1="3" y1="3" x2="37" y2="37" gradientUnits="userSpaceOnUse"><stop stopColor="#42e8ed"/><stop offset=".55" stopColor="#8b70ff"/><stop offset="1" stopColor="#ef83c2"/></linearGradient></defs>
    <rect x="1" y="1" width="38" height="38" rx="13" fill={`url(#${gradient})`}/>
    <path d="M15 11v17h13" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="m26 8 1.8 5.2L33 15l-5.2 1.8L26 22l-1.8-5.2L19 15l5.2-1.8L26 8Z" fill="white"/>
  </svg>;
}
