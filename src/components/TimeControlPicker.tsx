import React from 'react';
import {
  getPresetsByCategory,
  getTimeControlPreset,
  TIME_CONTROL_CATEGORIES,
  TimeControlCategory,
  TimeControlId,
} from '../game/timeControls';

interface TimeControlPickerProps {
  selectedId: TimeControlId;
  onChange: (id: TimeControlId) => void;
  allowUntimed?: boolean;
  compact?: boolean;
}

const CATEGORY_GLYPH: Record<TimeControlCategory, string> = {
  bullet: '⚡',
  blitz: '🔥',
  rapid: '⏱',
  daily: '☀',
  untimed: '∞',
};

export const TimeControlPicker: React.FC<TimeControlPickerProps> = ({
  selectedId,
  onChange,
  allowUntimed = true,
  compact = false,
}) => {
  const activePreset = getTimeControlPreset(selectedId);
  const activeCategory = activePreset.category;
  const presets = activeCategory === 'untimed' ? [] : getPresetsByCategory(activeCategory);

  const handleSelectCategory = (cat: TimeControlCategory) => {
    if (cat === 'untimed') {
      onChange('untimed');
      return;
    }
    const meta = TIME_CONTROL_CATEGORIES.find((c) => c.id === cat);
    if (meta) {
      onChange(meta.defaultPresetId);
    }
  };

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      {/* Category Row: Bullet · Blitz · Rapid · Daily (+ optional Untimed) */}
      <div
        role="radiogroup"
        aria-label="Chess Time Control Category"
        className={`grid gap-1 ${allowUntimed ? 'grid-cols-5' : 'grid-cols-4'}`}
      >
        {TIME_CONTROL_CATEGORIES.map((cat) => {
          const isSelected = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => handleSelectCategory(cat.id)}
              title={`${cat.label} — ${cat.tagline}`}
              className={`px-2 ${
                compact ? 'py-1' : 'py-1.5'
              } border text-center transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-1 ${
                isSelected
                  ? 'bg-[#2a2240] text-[#faf5e8] font-bold'
                  : 'bg-[#151123] border-[#2e2644] text-[#bfb399] hover:text-[#faf5e8] hover:border-[#554778]'
              }`}
              style={isSelected ? { borderColor: cat.accentColor } : undefined}
            >
              <span
                aria-hidden="true"
                className="text-[11px] leading-none"
                style={{ color: cat.accentColor }}
              >
                {CATEGORY_GLYPH[cat.id]}
              </span>
              <span className="text-[11px] font-display tracking-wide">{cat.label}</span>
            </button>
          );
        })}

        {allowUntimed && (
          <button
            type="button"
            role="radio"
            aria-checked={activeCategory === 'untimed'}
            onClick={() => handleSelectCategory('untimed')}
            title="Untimed — No chess clock"
            className={`px-2 ${
              compact ? 'py-1' : 'py-1.5'
            } border text-center transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-1 ${
              activeCategory === 'untimed'
                ? 'bg-[#2a2240] border-[#a69474] text-[#faf5e8] font-bold'
                : 'bg-[#151123] border-[#2e2644] text-[#8c8068] hover:text-[#faf5e8] hover:border-[#554778]'
            }`}
          >
            <span aria-hidden="true" className="text-[11px] leading-none font-mono-tabular">
              ∞
            </span>
            <span className="text-[11px] font-display tracking-wide">Off</span>
          </button>
        )}
      </div>

      {/* Sub-Preset Row + Quiet Description */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {presets.length > 0 ? (
          <div
            role="radiogroup"
            aria-label={`${activePreset.categoryLabel} Time Presets`}
            className="flex items-center gap-1"
          >
            {presets.map((p) => {
              const isSelected = selectedId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onChange(p.id)}
                  className={`px-2.5 py-0.5 border text-[11px] font-mono-tabular transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-[#211b36] text-[#faf5e8] font-bold'
                      : 'bg-[#120e1e] border-[#2c2442] text-[#9e9278] hover:text-[#faf5e8] hover:border-[#524570]'
                  }`}
                  style={isSelected ? { borderColor: p.accentColor } : undefined}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="text-[11px] font-mono-tabular text-[#a69474]">
            Clock Disabled (Untimed)
          </span>
        )}
        <span className="text-[10.5px] text-[#9e9278] truncate">
          {activePreset.description}
        </span>
      </div>
    </div>
  );
};
