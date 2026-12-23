import React from 'react';
import { PieceColor, PieceType, PowerId } from '../game/chessEngine';

export const TitleLockupSvg: React.FC = () => (
  <svg
    viewBox="0 0 560 156"
    className="w-full max-w-[520px] h-auto select-none drop-shadow-[0_10px_24px_rgba(0,0,0,0.85)]"
    role="img"
    aria-label="Aetheria Gambit: Sanctum of the Obsidian Crown"
  >
    {/* Pixel-Stepped Obsidian & Gold Crest Frame */}
    <path
      d="M24 22 H536 V30 H544 V126 H536 V134 H24 V126 H16 V30 H24 Z"
      fill="#120f1d"
      stroke="#07050c"
      strokeWidth="4"
    />
    <path
      d="M28 26 H532 V130 H28 Z"
      fill="none"
      stroke="#d99b26"
      strokeWidth="2"
      strokeDasharray="12 4"
    />
    {/* Corner Pixel Rivets */}
    <rect x="22" y="20" width="10" height="10" fill="#f5b83d" stroke="#161224" strokeWidth="2" />
    <rect x="528" y="20" width="10" height="10" fill="#f5b83d" stroke="#161224" strokeWidth="2" />
    <rect x="22" y="126" width="10" height="10" fill="#f5b83d" stroke="#161224" strokeWidth="2" />
    <rect x="528" y="126" width="10" height="10" fill="#f5b83d" stroke="#161224" strokeWidth="2" />

    {/* Center Top Pixel Crown & Crossed Blades Emblem */}
    <g transform="translate(248, 2)">
      <path d="M8 24 L14 8 L32 18 L50 8 L56 24 Z" fill="#161224" />
      <path d="M12 22 L16 11 L32 20 L48 11 L52 22 Z" fill="#f5b83d" />
      <rect x="29" y="6" width="6" height="6" fill="#3be8ff" stroke="#161224" strokeWidth="1.5" />
      <rect x="14" y="22" width="36" height="4" fill="#9c6514" />
    </g>

    {/* Primary Display Title */}
    <text
      x="280"
      y="76"
      textAnchor="middle"
      fill="#faf5e8"
      stroke="#09070f"
      strokeWidth="6"
      style={{
        fontFamily: "'Cinzel', serif",
        fontWeight: 800,
        fontSize: '41px',
        letterSpacing: '0.09em',
        paintOrder: 'stroke fill',
      }}
    >
      AETHERIA GAMBIT
    </text>
    {/* Top Specular Gold Overlay Line */}
    <text
      x="280"
      y="75"
      textAnchor="middle"
      fill="#f5b83d"
      style={{
        fontFamily: "'Cinzel', serif",
        fontWeight: 800,
        fontSize: '41px',
        letterSpacing: '0.09em',
      }}
    >
      AETHERIA GAMBIT
    </text>

    {/* Decorative Divider Sword Line */}
    <path d="M96 92 H242" stroke="#d99b26" strokeWidth="2" />
    <rect x="276" y="88" width="8" height="8" transform="rotate(45 280 92)" fill="#3be8ff" />
    <path d="M318 92 H464" stroke="#b469ff" strokeWidth="2" />

    {/* Subtitle */}
    <text
      x="280"
      y="115"
      textAnchor="middle"
      fill="#dfd3b8"
      style={{
        fontFamily: "'Cinzel', serif",
        fontWeight: 600,
        fontSize: '13.5px',
        letterSpacing: '0.24em',
      }}
    >
      SANCTUM OF THE OBSIDIAN CROWN
    </text>
  </svg>
);

export const FactionPortraitSvg: React.FC<{ color: PieceColor; isTurn: boolean; inCheck?: boolean }> = ({
  color,
  isTurn,
  inCheck,
}) => {
  const isWhite = color === 'w';
  return (
    <svg
      viewBox="0 0 32 32"
      className="w-11 h-11 shrink-0 pixelated"
      role="img"
      aria-label={isWhite ? 'Solaris Sovereign Portrait' : 'Umbralis Sovereign Portrait'}
    >
      {/* Outer Frame */}
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        fill={isWhite ? '#1b1729' : '#130e21'}
        stroke={inCheck ? '#ef4444' : isTurn ? (isWhite ? '#f5b83d' : '#b469ff') : '#38304c'}
        strokeWidth="2"
      />
      {isWhite ? (
        /* Solaris Paladin King Pixel Art */
        <g>
          {/* Radiant Halo */}
          <rect x="8" y="4" width="16" height="2" fill="#f5b83d" />
          <rect x="10" y="6" width="12" height="3" fill="#ffd97d" />
          {/* Crown */}
          <rect x="9" y="8" width="14" height="4" fill="#f5b83d" />
          <rect x="14" y="7" width="4" height="3" fill="#3be8ff" />
          {/* Visor & Helm */}
          <rect x="9" y="12" width="14" height="10" fill="#fbf6ea" />
          <rect x="11" y="15" width="4" height="2" fill="#3be8ff" />
          <rect x="17" y="15" width="4" height="2" fill="#3be8ff" />
          <rect x="15" y="14" width="2" height="6" fill="#d99b26" />
          {/* Pauldrons */}
          <rect x="5" y="22" width="22" height="7" fill="#ded0b6" />
          <rect x="7" y="23" width="18" height="4" fill="#f5b83d" />
        </g>
      ) : (
        /* Umbralis Arch-Lich Sovereign Pixel Art */
        <g>
          {/* Dark Iron Spires */}
          <rect x="9" y="5" width="3" height="5" fill="#b469ff" />
          <rect x="15" y="4" width="2" height="6" fill="#ff3b7d" />
          <rect x="20" y="5" width="3" height="5" fill="#b469ff" />
          <rect x="8" y="9" width="16" height="3" fill="#302947" />
          {/* Hooded Skull Visage */}
          <rect x="8" y="12" width="16" height="10" fill="#1c172b" />
          <rect x="11" y="15" width="3" height="2" fill="#ff3b7d" />
          <rect x="18" y="15" width="3" height="2" fill="#ff3b7d" />
          {/* Amethyst Mantle */}
          <rect x="5" y="22" width="22" height="7" fill="#302947" />
          <rect x="8" y="23" width="16" height="4" fill="#b469ff" />
        </g>
      )}
    </svg>
  );
};

export const MiniPieceIconSvg: React.FC<{ type: PieceType; color: PieceColor }> = ({ type, color }) => {
  const fill = color === 'w' ? '#faf5e8' : '#b469ff';
  const stroke = '#0b0914';
  return (
    <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 inline-block shrink-0" aria-hidden="true">
      {type === 'p' && (
        <path d="M6 3h4v4H6zM5 8h6v3H5zM3 12h10v2H3z" fill={fill} stroke={stroke} strokeWidth="1" />
      )}
      {type === 'n' && (
        <path d="M5 2h6l2 4-3 2 2 4H4V9l2-3-2-1z" fill={fill} stroke={stroke} strokeWidth="1" />
      )}
      {type === 'b' && (
        <path d="M7 2h2v2h2v4H9v3h3v3H4v-3h3V8H5V4h2z" fill={fill} stroke={stroke} strokeWidth="1" />
      )}
      {type === 'c' && (
        <path d="M3 2h2v3h6V2h2v6l-5 4-5-4V2zM4 12h8v2H4z" fill={fill} stroke={stroke} strokeWidth="1" />
      )}
      {type === 'v' && (
        <path d="M1 3l4 2 3-3 3 3 4-2-2 5-5 4-5-4-2-5zM4 12h8v2H4z" fill={fill} stroke={stroke} strokeWidth="1" />
      )}
      {type === 'l' && (
        <path d="M8 1l3 5H9.5v5H12v2H4v-2h2.5V6H5l3-5zM3 13h10v2H3z" fill={fill} stroke={stroke} strokeWidth="1" />
      )}
      {type === 'r' && (
        <path d="M3 2h2v2h2V2h2v2h2V2h2v4H3zM5 6h6v6H5zM3 12h10v2H3z" fill={fill} stroke={stroke} strokeWidth="1" />
      )}
      {type === 's' && (
        <path d="M4 2h8v3H4zM2 5h12v5l-6 3-6-3V5zM3 13h10v2H3z" fill={fill} stroke={stroke} strokeWidth="1" />
      )}
      {type === 'a' && (
        <path d="M8 1l3 3-3 3-3-3 3-3zM5 8h6l1 4H4l1-4zM3 12h10v2H3z" fill={fill} stroke={stroke} strokeWidth="1" />
      )}
      {type === 'd' && (
        <path d="M2 2l3 2 1-2 2 2 2-2 1 2 3-2-1 5-2 1 1 4H4l1-4-2-1-1-5zM3 13h10v2H3z" fill={fill} stroke={stroke} strokeWidth="1" />
      )}
      {type === 'q' && (
        <path d="M2 3l3 4 3-5 3 5 3-4-2 8H4zM3 12h10v2H3z" fill={fill} stroke={stroke} strokeWidth="1" />
      )}
      {type === 'k' && (
        <path d="M7 1h2v2h2v2H9v2h4v5H3V7h4V5H5V3h2zM3 13h10v2H3z" fill={fill} stroke={stroke} strokeWidth="1" />
      )}
    </svg>
  );
};

export const ManaCrystalSvg: React.FC<{ filled: boolean; color?: PieceColor }> = ({
  filled,
  color = 'w',
}) => {
  const fill = color === 'w' ? '#3be8ff' : '#c084fc';
  const top = color === 'w' ? '#d8fbff' : '#f3e8ff';
  return (
    <svg viewBox="0 0 14 16" className="w-3 h-3.5 shrink-0" aria-hidden="true">
      <polygon points="7,1 13,5 11,15 3,15 1,5" fill="#0d0b14" stroke="#2f2847" strokeWidth="1.5" />
      {filled && (
        <>
          <polygon points="7,2.5 11,5.5 9.5,13.5 4.5,13.5 3,5.5" fill={fill} />
          <polygon points="7,2.5 10,5.5 7,7 4,5.5" fill={top} />
        </>
      )}
    </svg>
  );
};

export const PowerIconSvg: React.FC<{ powerId: PowerId; className?: string }> = ({
  powerId,
  className = 'w-4 h-4 shrink-0',
}) => {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {powerId === 'aegis_ward' && (
        <g>
          <path
            d="M12 2L4 5v6c0 5.2 3.4 9.7 8 11 4.6-1.3 8-5.8 8-11V5l-8-3z"
            fill="#f5b83d"
            stroke="#09070f"
            strokeWidth="2"
          />
          <path d="M12 5l5 2v4c0 3.3-2 6.3-5 7.4V5z" fill="#fff3c4" opacity="0.6" />
        </g>
      )}
      {powerId === 'transmute' && (
        <g>
          <circle cx="12" cy="12" r="9" fill="#0d261f" stroke="#34d399" strokeWidth="2.2" />
          <path d="M7 9h8l-2-2m4 8H9l2 2" stroke="#a7f3d0" strokeWidth="2" fill="none" strokeLinecap="square" />
          <rect x="10.5" y="10.5" width="3" height="3" fill="#f5b83d" />
        </g>
      )}
      {powerId === 'frost_bind' && (
        <g>
          <polygon
            points="12,2 15,8 22,12 15,16 12,22 9,16 2,12 9,8"
            fill="#67d4ff"
            stroke="#09070f"
            strokeWidth="2"
          />
          <polygon points="12,6 14,10 18,12 14,14 12,18 10,14 6,12 10,10" fill="#e6faff" />
        </g>
      )}
      {powerId === 'shadow_swap' && (
        <g>
          <circle cx="12" cy="12" r="9" fill="#1c1433" stroke="#c084fc" strokeWidth="2.2" />
          <path d="M6 9h9l-2-2.5M18 15H9l2 2.5" stroke="#f0abfc" strokeWidth="2.2" fill="none" strokeLinecap="square" />
          <circle cx="7" cy="15" r="1.8" fill="#3be8ff" />
          <circle cx="17" cy="9" r="1.8" fill="#f5b83d" />
        </g>
      )}
      {powerId === 'soul_revive' && (
        <g>
          <polygon points="12,2 15,9 22,12 15,15 12,22 9,15 2,12 9,9" fill="#fbbf24" stroke="#09070f" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="3.5" fill="#fffbeb" />
        </g>
      )}
      {powerId === 'meteor_strike' && (
        <g>
          <path d="M19 3L11 11" stroke="#fde047" strokeWidth="3" strokeLinecap="square" />
          <path d="M16 2L9 9M21 7L14 14" stroke="#ff5c39" strokeWidth="2" />
          <circle cx="9.5" cy="14.5" r="6" fill="#ff5c39" stroke="#09070f" strokeWidth="2" />
          <circle cx="9.5" cy="14.5" r="2.8" fill="#fde047" />
        </g>
      )}
    </svg>
  );
};

export type ChronicleSpecialKind = 'castle' | 'promotion' | 'en_passant' | 'checkmate';

export const ChronicleSpecialIconSvg: React.FC<{
  kind: ChronicleSpecialKind;
  className?: string;
}> = ({ kind, className = 'w-3 h-3 shrink-0' }) => {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {kind === 'castle' && (
        <g>
          <path
            d="M4 5h4v3h2V5h4v3h2V5h4v6l-2 2v7H6v-7l-2-2V5z"
            fill="#f5b83d"
            stroke="#09070f"
            strokeWidth="2"
          />
          <rect x="10" y="13" width="4" height="7" fill="#1b152d" />
          <rect x="6" y="7" width="12" height="2" fill="#fff3c4" opacity="0.65" />
        </g>
      )}
      {kind === 'promotion' && (
        <g>
          <path
            d="M3 18L5 8l4.5 4L12 5l2.5 7L19 8l2 10H3z"
            fill="#fde047"
            stroke="#09070f"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          <rect x="10.2" y="12.5" width="3.6" height="3.6" fill="#34d399" />
          <rect x="4" y="18" width="16" height="3" fill="#d99b26" stroke="#09070f" strokeWidth="1.5" />
        </g>
      )}
      {kind === 'en_passant' && (
        <g>
          <path
            d="M4 17l7-7-3-3h10v10l-3-3-7 7-4-4z"
            fill="#3be8ff"
            stroke="#09070f"
            strokeWidth="1.8"
          />
        </g>
      )}
      {kind === 'checkmate' && (
        <g>
          <polygon
            points="12,2 15,8 22,9 17,14 18.5,21 12,17.5 5.5,21 7,14 2,9 9,8"
            fill="#ff4d6d"
            stroke="#09070f"
            strokeWidth="1.8"
          />
          <circle cx="12" cy="12" r="2.5" fill="#fff1f2" />
        </g>
      )}
    </svg>
  );
};

/**
 * Discrete Vitality / Material Dominance Pip Socket
 * 3 readable states: 'full', 'damaged', 'empty'
 */
export const VitalityPipSvg: React.FC<{ state: 'full' | 'damaged' | 'empty'; color: PieceColor }> = ({
  state,
  color,
}) => {
  const activeFill = color === 'w' ? '#f5b83d' : '#b469ff';
  const topHighlight = color === 'w' ? '#fff3c4' : '#e5c7ff';
  return (
    <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
      {/* Dark outer silhouette */}
      <polygon points="8,1 15,8 8,15 1,8" fill="#0d0b14" stroke="#2d2640" strokeWidth="1.5" />
      {state === 'full' && (
        <>
          <polygon points="8,3 13,8 8,13 3,8" fill={activeFill} />
          <polygon points="8,3 11,6 8,7 5,6" fill={topHighlight} />
        </>
      )}
      {state === 'damaged' && (
        <>
          <polygon points="8,3 13,8 8,13 3,8" fill={activeFill} opacity="0.45" />
          <line x1="4" y1="5" x2="12" y2="11" stroke="#0d0b14" strokeWidth="2" />
        </>
      )}
    </svg>
  );
};

export const HudSvgIcons = {
  HintScroll: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path d="M5 3h14v4h-2v11h2v3H5v-3h2V7H5V3z" fill="#181426" stroke="#09070f" strokeWidth="2" />
      <path d="M8 5h8v14H8V5z" fill="#dfd3b8" />
      <rect x="10" y="8" width="4" height="2" fill="#9c6514" />
      <rect x="10" y="12" width="4" height="2" fill="#3be8ff" />
    </svg>
  ),
  UndoHourglass: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path d="M5 3h14v3l-5 6 5 6v3H5v-3l5-6-5-6V3z" fill="#181426" stroke="#09070f" strokeWidth="2" />
      <path d="M7 5h10l-4 5H11L7 5zM11 14h2l4 5H7l4-5z" fill="#f5b83d" />
    </svg>
  ),
  FlipBoard: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" fill="#181426" stroke="#09070f" strokeWidth="2" />
      <rect x="5" y="5" width="7" height="7" fill="#faf5e8" />
      <rect x="12" y="5" width="7" height="7" fill="#4a4168" />
      <rect x="5" y="12" width="7" height="7" fill="#4a4168" />
      <rect x="12" y="12" width="7" height="7" fill="#faf5e8" />
    </svg>
  ),
  HearthFlame: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        d="M12 2C9 6 6 9 6 14a6 6 0 0012 0c0-5-3-8-6-12z"
        fill="#f5b83d"
        stroke="#09070f"
        strokeWidth="2"
      />
      <path d="M12 9c-1.5 2-3 3.5-3 6a3 3 0 006 0c0-2.5-1.5-4-3-6z" fill="#fff3c4" />
    </svg>
  ),
  Mute: ({ muted }: { muted: boolean }) => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4V9z" fill={muted ? '#6b6380' : '#f5b83d'} stroke="#09070f" strokeWidth="2" />
      {muted ? (
        <path d="M16 9l5 6m0-6l-5 6" stroke="#ef4444" strokeWidth="2.5" />
      ) : (
        <path d="M16 8c2 2 2 6 0 8m3-11c3 4 3 10 0 14" stroke="#3be8ff" strokeWidth="2" fill="none" />
      )}
    </svg>
  ),
  Pause: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <rect x="5" y="4" width="5" height="16" fill="#faf5e8" stroke="#09070f" strokeWidth="2" />
      <rect x="14" y="4" width="5" height="16" fill="#faf5e8" stroke="#09070f" strokeWidth="2" />
    </svg>
  ),
  Restart: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        d="M12 4V1L7 5l5 4V6a6 6 0 11-6 6H4a8 8 0 108-8z"
        fill="#f5b83d"
        stroke="#09070f"
        strokeWidth="1.5"
      />
    </svg>
  ),
  BoardPalette: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" fill="#181426" stroke="#09070f" strokeWidth="2" />
      <rect x="5" y="5" width="7" height="7" fill="#d8c7a6" />
      <rect x="12" y="5" width="7" height="7" fill="#52b788" />
      <rect x="5" y="12" width="7" height="7" fill="#67d4ff" />
      <rect x="12" y="12" width="7" height="7" fill="#c084fc" />
    </svg>
  ),
  TutorialBook: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path d="M4 4h7l1 1.5L13 4h7v15h-7l-1 1.5L11 19H4V4z" fill="#181426" stroke="#09070f" strokeWidth="2" />
      <path d="M6 6h5v11H6V6zm7 0h5v11h-5V6z" fill="#dfd3b8" />
      <rect x="7.5" y="8.5" width="2.5" height="1.5" fill="#9c6514" />
      <rect x="14" y="8.5" width="2.5" height="1.5" fill="#3be8ff" />
      <rect x="7.5" y="12" width="2.5" height="1.5" fill="#9c6514" />
      <rect x="14" y="12" width="2.5" height="1.5" fill="#9c6514" />
    </svg>
  ),
  OnlineDuel: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path d="M4 19l6-6-2-2 9-7 3 3-7 9-2-2-6 6-1-1z" fill="#3be8ff" stroke="#09070f" strokeWidth="1.5" />
      <path d="M20 19l-6-6 2-2-9-7-3 3 7 9 2-2 6 6 1-1z" fill="#f5b83d" stroke="#09070f" strokeWidth="1.5" />
    </svg>
  ),
  TrophyCup: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path d="M6 4h12v5a6 6 0 01-12 0V4z" fill="#f5b83d" stroke="#09070f" strokeWidth="1.8" />
      <path d="M4 5h2v4H4V5zm14 0h2v4h-2V5z" fill="#d99b26" stroke="#09070f" strokeWidth="1.4" />
      <rect x="10.5" y="14" width="3" height="4" fill="#d99b26" stroke="#09070f" strokeWidth="1.4" />
      <rect x="7" y="18" width="10" height="3" fill="#f5b83d" stroke="#09070f" strokeWidth="1.5" />
    </svg>
  ),
  ResignFlag: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <rect x="5" y="3" width="2.5" height="18" fill="#dfd3b8" stroke="#09070f" strokeWidth="1.2" />
      <path d="M7.5 4h11l-2.5 4.5 2.5 4.5h-11V4z" fill="#ff5c39" stroke="#09070f" strokeWidth="1.5" />
    </svg>
  ),
  MoveHistory: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <rect x="5" y="3" width="14" height="18" fill="#181426" stroke="#f5b83d" strokeWidth="1.8" />
      <rect x="8" y="7" width="8" height="2" fill="#dfd3b8" />
      <rect x="8" y="11" width="8" height="2" fill="#3be8ff" />
      <rect x="8" y="15" width="5" height="2" fill="#b469ff" />
    </svg>
  ),
  GoogleGlyph: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5.4c1.6 0 3 .6 4.1 1.6l3-3C17.2 2.2 14.8 1.2 12 1.2 7.6 1.2 3.8 3.7 2 7.4l3.5 2.7C6.4 7.4 9 5.4 12 5.4z"
      />
      <path
        fill="#4285F4"
        d="M22.5 12.2c0-.8-.1-1.5-.2-2.2H12v4.3h5.9c-.3 1.4-1 2.5-2.2 3.3l3.4 2.7c2-1.8 3.4-4.6 3.4-8.1z"
      />
      <path
        fill="#FBBC05"
        d="M5.5 14.6c-.2-.8-.4-1.7-.4-2.6s.1-1.8.4-2.6L2 6.7C1.3 8.3.9 10.1.9 12s.4 3.7 1.1 5.3l3.5-2.7z"
      />
      <path
        fill="#34A853"
        d="M12 22.8c2.9 0 5.4-1 7.1-2.6l-3.4-2.7c-1 .7-2.2 1.1-3.7 1.1-3 0-5.6-2-6.5-4.7L2 16.6C3.8 20.3 7.6 22.8 12 22.8z"
      />
    </svg>
  ),
};

