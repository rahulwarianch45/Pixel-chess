import React, { useState } from 'react';
import { ARCANE_POWERS, FANTASY_UNIT_LORE, PieceType } from '../game/chessEngine';
import { CAMPAIGN_CHAPTERS, TOTAL_CAMPAIGN_LEVELS } from '../game/levels';
import { RANK_TIERS } from '../game/ranking';
import { soundEngine } from '../game/soundEngine';
import { MiniPieceIconSvg, PowerIconSvg } from './TitleLockupSvg';

interface TutorialModalProps {
  isInMatch: boolean;
  onClose: () => void;
  onStartMatch: () => void;
}

const STEPS = [
  { id: 0, tabLabel: '1. Basics', title: 'Sanctum Combat & Controls' },
  { id: 1, tabLabel: '2. Pieces', title: 'Balanced Switchable Fantasy Units' },
  { id: 2, tabLabel: '3. Powers', title: 'The 6 Arcane Powers & Mana' },
  { id: 3, tabLabel: '4. 30 Levels', title: '6 Chapters & 8 Board Realms' },
  { id: 4, tabLabel: '5. Online & Rank', title: 'Online Multiplayer, ELO & Ladder' },
];

const FEATURED_UNITS: PieceType[] = ['c', 'v', 'l', 's', 'a', 'd'];

export const TutorialModal: React.FC<TutorialModalProps> = ({
  isInMatch,
  onClose,
  onStartMatch,
}) => {
  const [step, setStep] = useState(0);

  const goStep = (idx: number) => {
    setStep(Math.max(0, Math.min(STEPS.length - 1, idx)));
    soundEngine.playTutorialStep();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80"
    >
      <div className="w-full max-w-[660px] max-h-[88vh] flex flex-col bg-[#141022] border-2 border-[#f5b83d] shadow-[0_14px_0_#07050c] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#1b1530] border-b-2 border-[#352d4f] flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono-tabular font-semibold uppercase tracking-widest text-[#f5b83d]">
              SANCTUM CODEX · STEP {step + 1} OF {STEPS.length}
            </div>
            <h2
              id="tutorial-modal-title"
              className="font-display font-extrabold text-xl text-[#faf5e8]"
            >
              {STEPS[step].title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Tutorial"
            className="px-3 py-1.5 bg-[#231d38] hover:bg-[#322952] border border-[#5a4c82] text-xs font-semibold text-[#faf5e8] cursor-pointer whitespace-nowrap shrink-0"
          >
            Close [Esc]
          </button>
        </div>

        {/* Step Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Tutorial Chapters"
          className="px-5 py-2 bg-[#120e1e] border-b border-[#2c2442] flex flex-wrap gap-1.5"
        >
          {STEPS.map((s) => {
            const active = s.id === step;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => goStep(s.id)}
                className={`px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#2a2240] border-[#f5b83d] text-[#faf5e8]'
                    : 'bg-[#171326] border-[#2e2644] text-[#a69474] hover:text-[#faf5e8]'
                }`}
              >
                {s.tabLabel}
              </button>
            );
          })}
        </div>

        {/* Step Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs text-[#dfd3b8]">
          {step === 0 && (
            <div className="space-y-3">
              <p className="leading-relaxed">
                Command the <strong className="text-[#f5b83d]">Order of Solaris</strong> against the{' '}
                <strong className="text-[#b469ff]">Umbralis</strong>—either across 30 Campaign Boss
                Levels, Local 2-Player, or real-time Online Ranked Duels. Checkmate the enemy King
                to claim victory!
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 bg-[#1a152b] border border-[#352d4f] space-y-1">
                  <div className="font-display font-bold text-[#f5b83d]">Mouse &amp; Keyboard</div>
                  <p className="text-[#bfb399] leading-snug">
                    Click any friendly piece (or move cursor with <strong>WASD / Arrows</strong> and
                    press <strong>Space</strong>) to preview legal rune tiles and execute attacks.
                  </p>
                </div>
                <div className="p-3 bg-[#1a152b] border border-[#352d4f] space-y-1">
                  <div className="font-display font-bold text-[#3be8ff]">Mana &amp; Single-Use Powers</div>
                  <p className="text-[#bfb399] leading-snug">
                    Gain <strong>+1 Mana</strong> on every move and <strong>+2 Mana</strong> on
                    captures (up to 6 Mana). Each of the 6 Arcane Powers can be cast{' '}
                    <strong>once per match</strong> (1 power per turn via keys <strong>1–6</strong>).
                  </p>
                </div>
              </div>
              <div className="p-3 bg-[#1a152b] border border-[#352d4f] space-y-1">
                <div className="font-display font-bold text-[#34d399]">
                  Bullet · Blitz · Rapid · Daily Clocks
                </div>
                <p className="text-[#bfb399] leading-snug">
                  Choose <strong className="text-[#ff6b4a]">Bullet</strong> (1–2 min),{' '}
                  <strong className="text-[#f5b83d]">Blitz</strong> (3–5 min),{' '}
                  <strong className="text-[#3be8ff]">Rapid</strong> (10–15 min), or{' '}
                  <strong className="text-[#34d399]">Daily</strong> (1–7 days per move) before any
                  Campaign, 2P Local, or Online Arena match—or switch clocks <strong>Off</strong> for
                  untimed play. Running out of time results in a Flag Fall loss.
                </p>
              </div>
              <div className="p-3 bg-[#161224] border border-[#2f2847] font-mono-tabular text-[11px] text-[#bfb399]">
                Hotkeys: [1–6] Powers · [B] Switch Board · [T] Tutorial · [H] Hint · [Z] Undo · [F] Flip · [M] Mute · [P/Esc] Pause
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <p className="leading-relaxed">
                Customize your back rank before battle in the <strong>Switch Army</strong> tab or
                morph pieces mid-match with <strong>Transmute [2]</strong>. Both armies always mirror
                equal point totals for balanced competitive chess.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FEATURED_UNITS.map((pt) => {
                  const lore = FANTASY_UNIT_LORE.w[pt];
                  return (
                    <div
                      key={pt}
                      className="p-3 bg-[#1a152b] border border-[#352d4f] flex items-start gap-2.5"
                    >
                      <div className="p-1.5 bg-[#120e1e] border border-[#4a3f6b] shrink-0">
                        <MiniPieceIconSvg type={pt} color="w" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-[#faf5e8]">
                            {lore.title}
                          </span>
                          <span className="font-mono-tabular text-[#f5b83d] font-bold">
                            {lore.value} PT
                          </span>
                        </div>
                        <div className="text-[11px] text-[#3be8ff] font-medium">
                          {lore.moveClue}
                        </div>
                        <div className="text-[11px] text-[#a69474] mt-0.5">{lore.role}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-2.5">
              <p className="leading-relaxed">
                Each player may cast every Arcane Power <strong>once per match</strong> (both
                players &amp; AI bosses). Powers [1–3] are swift casts; Powers [4–6] end your turn.{' '}
                <strong className="text-[#ff5c39]">Meteor Strike [6] unlocks on Turn 12.</strong>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ARCANE_POWERS.map((pwr) => (
                  <div
                    key={pwr.id}
                    className="p-2.5 bg-[#1a152b] border border-[#352d4f] flex items-start gap-2.5"
                  >
                    <div className="mt-0.5 shrink-0">
                      <PowerIconSvg powerId={pwr.id} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display font-bold text-[#faf5e8]">
                          [{pwr.hotkey}] {pwr.name}
                        </span>
                        <span className="font-mono-tabular text-[11px] font-bold text-[#3be8ff] shrink-0">
                          {pwr.manaCost}M · {pwr.minTurn ? `T${pwr.minTurn}+` : '1×'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#bfb399] mt-0.5 leading-snug">
                        {pwr.targetingHint}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <p className="leading-relaxed">
                Conquer <strong>{TOTAL_CAMPAIGN_LEVELS} Campaign Levels</strong> across 6 mythic
                chapters and switch freely between <strong>8 handcrafted pixel-art Board Realms</strong>{' '}
                using <strong>[B]</strong> or the Boards tab.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CAMPAIGN_CHAPTERS.map((ch) => (
                  <div key={ch.chapter} className="p-2.5 bg-[#1a152b] border border-[#352d4f]">
                    <div className="font-display font-bold text-[#f5b83d]">
                      Chapter {ch.roman}
                    </div>
                    <div className="text-[#faf5e8] font-semibold truncate">{ch.title}</div>
                    <div className="text-[10.5px] font-mono-tabular text-[#a69474]">
                      Levels {ch.levelRange[0]}–{ch.levelRange[1]}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <p className="leading-relaxed">
                Sign in with <strong>Google</strong> to unlock real-time{' '}
                <strong className="text-[#3be8ff]">Online Multiplayer</strong>, FIDE-style{' '}
                <strong className="text-[#f5b83d]">Chess ELO Ranks</strong>, and the live{' '}
                <strong>Global Leaderboard</strong>.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 bg-[#1a152b] border border-[#352d4f] space-y-1">
                  <div className="font-display font-bold text-[#3be8ff]">
                    Random Matchmaking &amp; Private Rooms
                  </div>
                  <p className="text-[#bfb399] leading-snug">
                    Tap <strong>Find Random Battle</strong> to pair automatically with a live
                    opponent near your ELO, or share a 6-character Room Code with a friend!
                  </p>
                </div>
                <div className="p-3 bg-[#1a152b] border border-[#352d4f] space-y-1">
                  <div className="font-display font-bold text-[#f5b83d]">8 Competitive Rank Tiers</div>
                  <p className="text-[#bfb399] leading-snug">
                    All players begin at <strong>800 ELO (Bronze Squire)</strong>. Defeat higher
                    rated rivals for larger ELO gains and ascend toward{' '}
                    <strong>{RANK_TIERS[RANK_TIERS.length - 1].name} (2100+)</strong>.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-5 py-3 bg-[#120e1e] border-t-2 border-[#352d4f] flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => goStep(step - 1)}
            className="px-3.5 py-2 bg-[#1c172e] hover:bg-[#2a2242] disabled:opacity-40 border border-[#4a3f6b] text-xs font-semibold text-[#faf5e8] cursor-pointer"
          >
            ← Previous
          </button>

          <div className="flex items-center gap-2">
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => goStep(step + 1)}
                className="px-5 py-2 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-extrabold text-xs uppercase tracking-wider border-2 border-[#fff3c4] cursor-pointer"
              >
                Next Step →
              </button>
            ) : !isInMatch ? (
              <button
                type="button"
                onClick={onStartMatch}
                className="px-5 py-2 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-extrabold text-xs uppercase tracking-wider border-2 border-[#fff3c4] cursor-pointer"
              >
                Enter Battle →
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-extrabold text-xs uppercase tracking-wider border-2 border-[#fff3c4] cursor-pointer"
              >
                Return to Match
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
