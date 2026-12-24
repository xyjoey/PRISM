import { useState, type CSSProperties } from 'react';
import { Check, Plus } from 'lucide-react';
import { parseColor, toHex } from '../../site/lib/theme/color.ts';
import { hasBadge, knownBadges, setBadgeColour, toggleBadge, type KnownBadge } from '../model/badges.ts';
import { CONFIG, tableOf } from '../model/site.ts';
import { readTable } from '../model/toml.ts';
import { themeColour } from './LookPanel.tsx';
import { useStudio } from './studio.ts';

/** The badges of one paper, card or post. Every badge of the website is one click away, and new ones are made by writing them. */
export default function BadgesField({ id, value, onChange }: { id: string; value: string[]; onChange: (names: string[]) => void }) {
  const { files, language, t, edit } = useStudio();
  const [input, setInput] = useState('');
  const known = knownBadges(files, language.folder);
  const all: KnownBadge[] = [...known, ...value.filter((name) => !hasBadge(known.map((badge) => badge.name), name)).map((name) => ({ name }))];
  const theme = tableOf(readTable(files, CONFIG)?.theme);
  const usual = parseColor(theme.accent) ? String(theme.accent) : themeColour(theme, ['accent'])!;

  const add = () => {
    const name = input.trim();
    if (name && !hasBadge(value, name)) onChange([...value, all.find((badge) => hasBadge([badge.name], name))?.name ?? name]);
    setInput('');
  };

  return (
    <div className="badges">
      {all.map(({ name, label, colour }) => {
        const isOn = hasBadge(value, name);
        const rgb = parseColor(colour ?? '') ?? parseColor(usual)!;
        return (
          <span key={name} className="badge" data-on={isOn ? '' : undefined} style={{ '--badge': toHex(rgb) } as CSSProperties}>
            <button type="button" aria-pressed={isOn} onClick={() => onChange(toggleBadge(value, name))}>{isOn && <Check size={13} />}{label ?? name}</button>
            {isOn && <input type="color" title={t('badgeColour')} aria-label={`${name}: ${t('badgeColour')}`} value={toHex(rgb)} onChange={(event) => edit(t('badgeColour'), (every) => setBadgeColour(every, name, event.target.value), `badge/${name}`)} />}
          </span>
        );
      })}
      <span className="badge-new">
        <input
          id={id}
          value={input}
          placeholder={t('newBadge')}
          aria-label={t('newBadge')}
          onChange={(event) => setInput(event.target.value)}
          onBlur={add}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
            event.preventDefault();
            add();
          }}
        />
        <Plus size={14} />
      </span>
    </div>
  );
}
