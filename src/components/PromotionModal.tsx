import React, { useEffect, useRef, useState } from 'react';
import {
  ChessMove,
  CUSTOM_PROMOTION_PIECES,
  FANTASY_UNIT_LORE,
  PieceColor,
  PieceType,
  STANDARD_PROMOTION_PIECES,
} from '../game/chessEngine';
import { getPieceSpriteCanvas } from '../game/pixelSprites';
import { MiniPieceIconSvg } from './TitleLockupSvg';

interface PromotionModalProps {
  color: PieceColor;
  moves: ChessMove[];
  onChoose: (move: ChessMove) => void;
  onCancel: () => void;
}

const PixelSpritePreview: React.FC<{ color: PieceColor; type: PieceType }> = ({
  color,
  type,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fallbackIcon, setFallbackIcon] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setFallbackIcon(true);
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      const sprite = getPieceSpriteCanvas(color, type, 0, false);
      if (sprite && sprite.width > 0 && sprite.height > 0) {
        ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height);
      } else {
        setFallbackIcon(true);
      }
    } catch {
      setFallbackIcon(true);
    }
  }, [color, type]);

  if (fallbackIcon) {
    return (
      <div className="w-10 h-10 flex items-center justify-center">
        <MiniPieceIconSvg type={type} color={color} />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={40}
      height={40}
      className="w-10 h-10 shrink-0 [image-rendering:pixelated]"
      aria-hidden="true"
    />
  );
};

export const PromotionModal: React.FC<PromotionModalProps> = ({
  color,
  moves,
  onChoose,
  onCancel,
}) => {
  // Prevent ghost click/touch-up events from the opening board pointerdown from immediately
  // dismissing the modal or picking whichever piece happened to mount under the user's finger.
  const pressedTargetRef = useRef<string | null>(null);
  const resolvedRef = useRef<boolean>(false);

  const moveByType = new Map<PieceType, ChessMove>();
  for (const m of moves) {
    if (m.promotion) {
      moveByType.set(m.promotion, m);
    }
  }

  const commitChoice = (move: ChessMove) => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    onChoose(move);
  };

  const commitCancel = () => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    onCancel();
  };

  const factionTitle = color === 'w' ? 'Order of Solaris' : 'Onyx Vanguard';
  const accentText = color === 'w' ? 'text-[#f5b83d]' : 'text-[#c084fc]';
  const accentBorder = color === 'w' ? 'border-[#f5b83d]' : 'border-[#b66dff]';

  const renderChoiceButton = (pieceType: PieceType, isCustom: boolean) => {
    const matchingMove = moveByType.get(pieceType);
    if (!matchingMove) return null;
    const meta = FANTASY_UNIT_LORE[color][pieceType];

    return (
      <button
        key={pieceType}
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          pressedTargetRef.current = pieceType;
        }}
        onClick={(e) => {
          e.stopPropagation();
          // Allow keyboard activation (detail === 0) or a genuine press that began on this button
          if (e.detail !== 0 && pressedTargetRef.current !== pieceType) return;
          pressedTargetRef.current = null;
          commitChoice(matchingMove);
        }}
        className={`group p-2 sm:p-2.5 border-2 flex flex-col items-center text-center gap-1 transition-all cursor-pointer active:translate-y-0.5 select-none touch-manipulation ${
          isCustom
            ? 'bg-[#19142b] border-[#3be8ff]/70 hover:border-[#f5b83d] hover:bg-[#231b3d]'
            : 'bg-[#141121] border-[#3d3459] hover:border-[#f5b83d] hover:bg-[#1f1a33]'
        }`}
      >
        <div className="relative flex items-center justify-center">
          <PixelSpritePreview color={color} type={pieceType} />
          <span
            className={`absolute -top-1 -right-2 px-1 py-0.5 text-[9px] font-mono-tabular font-bold border leading-none ${
              isCustom
                ? 'bg-[#0e1e2b] border-[#3be8ff]/80 text-[#3be8ff]'
                : 'bg-[#1f182e] border-[#f5b83d]/70 text-[#f5b83d]'
            }`}
          >
            {meta.value} PT
          </span>
        </div>
        <span className="font-display font-bold text-[11px] sm:text-[12px] text-[#faf5e8] leading-tight group-hover:text-[#f5b83d]">
          {meta.title}
        </span>
        <span className="text-[9.5px] sm:text-[10px] text-[#a69474] leading-tight line-clamp-2">
          {meta.moveClue}
        </span>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="promotion-modal-title"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          pressedTargetRef.current = '__backdrop__';
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedTargetRef.current === '__backdrop__') {
          pressedTargetRef.current = null;
          commitCancel();
        }
      }}
    >
      <div
        className={`w-full max-w-[540px] max-h-[92dvh] overflow-y-auto bg-[#0f0c1a] border-2 ${accentBorder} shadow-[0_18px_50px_rgba(0,0,0,0.85)] p-3.5 sm:p-5 space-y-3.5`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#2b2442] pb-2.5">
          <div>
            <p className="text-[10px] font-mono-tabular uppercase tracking-widest text-[#a69474]">
              {factionTitle} · Pawn Ascension
            </p>
            <h2
              id="promotion-modal-title"
              className={`font-display font-bold text-base sm:text-xl tracking-wide ${accentText}`}
            >
              Choose Promoted Unit
            </h2>
            <p className="text-[11px] text-[#bfb399] mt-0.5">
              Convert your Vanguard into any Standard or Custom Fantasy class.
            </p>
          </div>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              pressedTargetRef.current = '__cancel__';
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (e.detail !== 0 && pressedTargetRef.current !== '__cancel__') return;
              pressedTargetRef.current = null;
              commitCancel();
            }}
            className="px-2.5 py-1 text-[11px] font-mono-tabular uppercase bg-[#1a152b] hover:bg-[#27203f] border border-[#3a3154] text-[#dfd3b8] cursor-pointer shrink-0"
          >
            Cancel
          </button>
        </div>

        {/* Standard Chess Classes */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono-tabular uppercase tracking-widest text-[#f5b83d]">
              Standard Classes
            </span>
            <span className="text-[10px] text-[#8c8068]">Classic Royal Roster</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {STANDARD_PROMOTION_PIECES.map((pt) => renderChoiceButton(pt, false))}
          </div>
        </div>

        {/* Custom Fantasy Classes */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono-tabular uppercase tracking-widest text-[#3be8ff]">
              Custom Fantasy Classes
            </span>
            <span className="text-[10px] text-[#8c8068]">Arcane Vanguard Roster</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CUSTOM_PROMOTION_PIECES.map((pt) => renderChoiceButton(pt, true))}
          </div>
        </div>
      </div>
    </div>
  );
};
