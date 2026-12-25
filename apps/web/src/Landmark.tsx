/** One drawing per territory that says what the ground is, and how high each ground stands. */
import type { ReactNode } from "react";

const ink = "#2b1b0e";

const landmarks: Record<string, ReactNode> = {
  peaks: <>
    <path fill="#8d8f96" d="M-30,18 L-8,-22 L8,6 L16,-8 L32,18 Z" />
    <path fill="#f4f1e6" d="M-16,-8 L-8,-22 L0,-8 L-5,-11 L-9,-5 L-12,-10 Z M11,1 L16,-8 L22,2 L17,0 Z" />
  </>,
  ice: <>
    <path fill="#dff1f8" d="M-30,16 L-20,-6 L-8,4 L0,-24 L12,0 L20,-8 L30,16 Z" />
    <path fill="#9cc8dc" d="M0,-24 L12,0 L6,16 L2,-2 Z M-20,-6 L-12,16 L-24,16 Z" />
  </>,
  sand: <>
    <path fill="#e8bd74" d="M-32,16 Q-12,-18 6,16 Z" />
    <path fill="#f4d490" d="M-4,16 Q14,-6 32,16 Z" />
    <circle fill="#ffe29a" cx="14" cy="-16" r="7" />
  </>,
  marsh: <>
    <ellipse fill="#6fb6c4" cx="0" cy="13" rx="30" ry="8" />
    <path fill="none" stroke="#c9e08a" d="M-10,13 Q-12,-2 -18,-12 M-6,13 V-18 M-2,13 Q2,0 8,-10 M14,13 V-4" />
    <path fill="#8a5a2c" d="M-9,-24 h6 v12 h-6 Z M11,-10 h6 v9 h-6 Z" />
  </>,
  forest: <>
    <path fill="#2f6a38" d="M-30,14 L-18,-12 L-6,14 Z M6,14 L18,-12 L30,14 Z" />
    <path fill="#3f8246" d="M-15,18 L0,-24 L15,18 Z" />
    <path fill="none" d="M-18,14 v6 M0,18 v6 M18,14 v6" />
  </>,
  grass: <>
    <path fill="none" d="M0,20 V2" />
    <path fill="#86b04e" d="M0,6 C-26,10 -24,-18 -8,-14 C-8,-28 12,-28 11,-14 C28,-16 24,10 0,6 Z" />
    <g fill="#ffd9e2" stroke="none"><circle cx="-9" cy="-6" r="3.5" /><circle cx="6" cy="-14" r="3.5" /><circle cx="11" cy="-2" r="3.5" /></g>
  </>,
  rock: <>
    <path fill="#b57c58" d="M-30,18 L-20,-10 H16 L30,18 Z" />
    <path fill="#d9a377" d="M-20,-10 H16 L19,-4 H-22 Z" />
    <path fill="none" d="M-6,-4 L-10,18 M10,-4 L14,8" />
  </>,
  steppe: <>
    <path fill="none" stroke="#e8da86" d="M-6,16 Q-12,0 -26,-6 M-2,16 Q-4,-6 -10,-20 M2,16 Q6,-6 18,-18 M6,16 Q14,2 28,-2 M0,16 V-10" />
    <path fill="none" d="M-20,18 H20" />
  </>,
  paving: <>
    <path fill="#c9bfa8" d="M-10,18 V-14 Q0,-26 10,-14 V18 Z" />
    <path fill="none" d="M-4,-8 H4 M-4,0 H4 M-20,19 H20" />
  </>,
  snow: <path fill="#f4f7fa" d="M-28,16 Q-18,-8 -4,4 Q6,-18 28,16 Z" />,
  field: <path fill="none" stroke="#e8cf80" d="M-22,16 V-6 M-10,16 V-12 M2,16 V-8 M14,16 V-14" />
};

/** 1 stands above its neighbours, -1 lies below them. */
const heights: Record<string, number> = { peaks: 1, ice: 1, rock: 1, marsh: -1, wave: -1 };

export const groundHeight = (texture: string) => heights[texture] ?? 0;

export function Landmark({ texture, x, y }: { texture: string; x: number; y: number }) {
  const art = landmarks[texture];
  if (!art) return null;
  return (
    <g className="landmark" transform={`translate(${x} ${y})`} aria-hidden="true">
      <ellipse className="landmark-shade" cx="3" cy="19" rx="30" ry="7" />
      <g stroke={ink} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">{art}</g>
    </g>
  );
}
