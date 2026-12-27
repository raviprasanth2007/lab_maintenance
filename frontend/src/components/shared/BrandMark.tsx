import React from 'react';
import { Atom, BrainCircuit, FlaskConical, Monitor } from 'lucide-react';

export function LabSphereLogo({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="LabSphere Logo"
      className="shrink-0"
    >
      <rect x="1" y="1" width="38" height="38" rx="9" fill="#E6A375" />
      <path
        d="M20 7L30.5 13.1V25.9L20 32L9.5 25.9V13.1L20 7Z"
        stroke="#363B43"
        strokeOpacity="0.22"
        strokeWidth="1.2"
      />
      <path
        d="M16.5 12H23.5M18 12V18.2L13.3 25.4C12.7 26.3 13.4 27.5 14.5 27.5H25.5C26.6 27.5 27.3 26.3 26.7 25.4L22 18.2V12"
        stroke="#363B43"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15.1 23.1H24.9L26 25.1C26.2 25.5 25.9 26 25.4 26H14.6C14.1 26 13.8 25.5 14 25.1L15.1 23.1Z"
        fill="#363B43"
      />
      <circle cx="22.1" cy="15.3" r="1.1" fill="#F1EBE4" />
    </svg>
  );
}

export interface LabVisualIdentity {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function getLabIdentity(code?: string | null): LabVisualIdentity {
  switch ((code || '').toUpperCase()) {
    case 'AIDS':
      return { label: 'AI & Data Science', icon: BrainCircuit };
    case 'CSE':
      return { label: 'Computer Science', icon: Monitor };
    case 'PHY':
      return { label: 'Physics', icon: Atom };
    case 'CHEM':
      return { label: 'Chemistry', icon: FlaskConical };
    default:
      return { label: 'Laboratory', icon: FlaskConical };
  }
}

export const CHART_PALETTE = [
  '#E6A375', // Apricot
  '#363B43', // Storm Grey
  '#777D85', // Slate Grey
  '#C5A38D', // Muted Clay
  '#B9B4AC', // Warm Stone
  '#F0C6A8', // Soft Apricot
];

export const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#F8F4EF',
  border: '1px solid #C8C4BE',
  borderRadius: '10px',
  boxShadow: '0 8px 24px rgba(41, 45, 52, 0.12)',
  fontSize: '12px',
  color: '#363B43',
};
