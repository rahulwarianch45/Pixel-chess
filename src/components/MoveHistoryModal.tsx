import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChessMove, getPowerMeta } from '../game/chessEngine';
import { ChronicleSpecialIconSvg, PowerIconSvg } from './TitleLockupSvg';

export interface MoveHistoryPair {
  turnNum: number;
  white?: ChessMove;
  black?: ChessMove;
}

interface MoveHistoryModalProps {
  pairs: MoveHistoryPair[];
  totalPly: number;
  whiteLabel: string;
  blackLabel: string;
  onClose: () => void;
}

function formatMovesText(pairs: MoveHistoryPair[]): string {
  return pairs
    .map((p) => {
      const w = p.white?.san ?? '';
      const b = p.black?.san ?? '';
      return b ? `${p.turnNum}. ${w} ${b}` : `${p.turnNum}. ${w}`;
    })
    .join(' ');
}

export const MoveHistoryModal: React.FC<MoveHistoryModalProps> = ({
  pairs,
  totalPly,
  whiteLabel,
  blackLabel,
  onClose,
}) => {
  const endRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);

  const formattedText = useMemo(() => formatMovesText(pairs), [pairs]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [totalPly]);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(id);
  }, [copied]);

  const handleCopy = async () => {
    if (!formattedText) return;
    try {
      await navigator.clipboard.writeText(formattedText);
      setCopied(true);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const renderMoveCell = (move: ChessMove | undefined, baseTextClass: string) => {
    if (!move) {
      return <span className={`col-span-5 ${baseTextClass}`}>—</span>;
    }
    const powerMeta = move.powerId ? getPowerMeta(move.powerId) : null;
    const isCastle = Boolean(move.isCastleKingside || move.isCastleQueenside);
    const isPromotion = Boolean(move.promotion);
    const isEnPassant = Boolean(move.isEnPassant);
    const isCheckmate = Boolean(move.resultsInCheckmate || move.san.endsWith('#'));

    let iconNode: React.ReactNode = null;
    let actionTitle = move.san;
    let toneClass = baseTextClass;

    if (powerMeta && move.powerId) {
      iconNode = <PowerIconSvg powerId={move.powerId} className="w-3.5 h-3.5 shrink-0" />;
      actionTitle = `Arcane Power: ${powerMeta.name} (${move.san})`;
      toneClass = 'text-[#67e8f9] font-semibold';
    } else if (isPromotion) {
      iconNode = <ChronicleSpecialIconSvg kind="promotion" className="w-3.5 h-3.5 shrink-0" />;
      actionTitle = `Pawn Promotion (${move.san})`;
      toneClass = 'text-[#fde047] font-semibold';
    } else if (isCastle) {
      iconNode = <ChronicleSpecialIconSvg kind="castle" className="w-3.5 h-3.5 shrink-0" />;
      actionTitle = move.isCastleQueenside
        ? `Queenside Castling (${move.san})`
        : `Kingside Castling (${move.san})`;
      toneClass = 'text-[#f5b83d] font-semibold';
    } else if (isEnPassant) {
      iconNode = <ChronicleSpecialIconSvg kind="en_passant" className="w-3.5 h-3.5 shrink-0" />;
      actionTitle = `En Passant (${move.san})`;
      toneClass = 'text-[#3be8ff] font-medium';
    } else if (isCheckmate) {
      iconNode = <ChronicleSpecialIconSvg kind="checkmate" className="w-3.5 h-3.5 shrink-0" />;
      actionTitle = `Checkmate (${move.san})`;
      toneClass = 'text-[#ff6b81] font-bold';
    }

    return (
      <span
        title={actionTitle}
        className={`col-span-5 inline-flex items-center gap-1.5 min-w-0 ${toneClass}`}
      >
        {iconNode}
        <span className="truncate">{move.san}</span>
      </span>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="move-history-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[460px] max-h-[82vh] flex flex-col bg-[#141022] border-2 border-[#f5b83d] shadow-[0_14px_0_#07050c] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#1b1530] border-b-2 border-[#352d4f] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-mono-tabular font-semibold uppercase tracking-widest text-[#f5b83d]">
              {totalPly} PLY · {pairs.length} {pairs.length === 1 ? 'TURN' : 'TURNS'}
            </div>
            <h2
              id="move-history-modal-title"
              className="font-display font-extrabold text-xl text-[#faf5e8]"
            >
              Move History
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Move History"
            className="px-3 py-1.5 bg-[#231d38] hover:bg-[#322952] border border-[#5a4c82] text-xs font-semibold text-[#faf5e8] cursor-pointer whitespace-nowrap shrink-0"
          >
            Close [Esc]
          </button>
        </div>

        {/* Column Header */}
        <div className="grid grid-cols-12 px-5 py-2 bg-[#120e1e] border-b border-[#2c2442] text-[10px] font-mono-tabular uppercase tracking-wider text-[#a69474]">
          <span className="col-span-2">#</span>
          <span className="col-span-5 truncate pr-2 text-[#f5b83d]">{whiteLabel}</span>
          <span className="col-span-5 truncate text-[#b469ff]">{blackLabel}</span>
        </div>

        {/* Move List */}
        <div
          data-testid="move-history-modal-list"
          className="flex-1 overflow-y-auto px-4 py-2 space-y-1 text-sm font-mono-tabular"
        >
          {pairs.length === 0 ? (
            <div className="py-12 text-center space-y-1 font-sans">
              <div className="text-sm font-semibold text-[#dfd3b8]">No moves played yet</div>
              <div className="text-xs text-[#8c8068]">
                Every move and Arcane Power cast will be recorded here.
              </div>
            </div>
          ) : (
            pairs.map((pair) => (
              <div
                key={pair.turnNum}
                className="grid grid-cols-12 items-center px-2 py-1.5 odd:bg-[#1b172b]/70 border border-transparent hover:border-[#352d4f]"
              >
                <span className="col-span-2 text-xs text-[#8c8068]">{pair.turnNum}.</span>
                {renderMoveCell(pair.white, 'text-[#faf5e8] font-medium')}
                {renderMoveCell(pair.black, 'text-[#b469ff] font-medium')}
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-[#100d1b] border-t-2 border-[#352d4f] flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={pairs.length === 0}
            onClick={() => void handleCopy()}
            className="px-3.5 py-2 bg-[#1b2d3b] hover:bg-[#234054] disabled:opacity-40 border border-[#3be8ff] text-xs font-semibold text-[#e0faff] cursor-pointer whitespace-nowrap"
          >
            {copied ? 'Copied Moves!' : 'Copy Moves'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#d99b26] hover:bg-[#f5b83d] border border-[#fff3c4] text-xs font-display font-bold uppercase tracking-wider text-[#09070f] cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
