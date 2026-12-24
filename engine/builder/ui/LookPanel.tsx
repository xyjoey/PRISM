// Colours, fonts and shape of the whole website.
import { fontList, themeList, themeSchema } from '../../schema/theme.ts';
import type { Path } from '../../schema/index.ts';
import { withFile } from '../model/project.ts';
import { CONFIG, tableOf, textOf } from '../model/site.ts';
import { readTable, type Data } from '../model/toml.ts';
import { Field, LongText, More } from './controls.tsx';
import SchemaForm from './SchemaForm.tsx';
import SourceEditor from './SourceEditor.tsx';
import { useStudio } from './studio.ts';

const colours = ['background', 'text', 'dark'];

export default function LookPanel() {
  const { files, t, edit } = useStudio();
  const config = readTable(files, CONFIG);
  if (config === null) return <SourceEditor file={CONFIG} />;

  const styles = `content/${textOf(tableOf(config.theme).css) || 'custom.css'}`;
  const form = { schema: themeSchema, file: CONFIG, path: ['theme'] };
  return (
    <>
      <header className="panel-head"><h2>{t('look')}</h2></header>
      <SchemaForm {...form} skip={[...colours, 'css']} />
      <More label={t('moreColours')}><SchemaForm {...form} only={colours} /></More>
      <More label={t('ownStyles')} open={Boolean(files.texts[styles])}>
        <Field label="CSS" help={t('ownStylesHelp')} htmlFor={styles}>
          <LongText id={styles} className="source" rows={6} value={files.texts[styles] ?? ''} onChange={(text) => edit(t('ownStyles'), (all) => withFile(all, styles, text || undefined), styles)} />
        </Field>
      </More>
    </>
  );
}

/** The Chinese fonts are named in the stylesheet of the website, which the Builder does not load. */
const familyOf = (font: string) => fontList.find(({ name }) => name === font)?.heading.replace(/,?\s*var\([^)]*\)/g, '');

/** What a colour is as long as nobody sets it */
export function themeColour(theme: Data, path: Path): string | undefined {
  const { sample } = themeList.find(({ name }) => name === theme.name) ?? themeList[0];
  const { background, text, accent } = path.includes('dark') ? sample.dark : sample.light;
  return { background, text, accent }[String(path.at(-1))];
}

/** Each theme as a small page, half in light and half in dark. */
export function ThemeChoice({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const { locale } = useStudio();
  const chosen = value || themeList[0].name;

  return (
    <>
      <div className="themes" role="radiogroup">
        {themeList.map(({ name, title, description, font, headingWeight, headingTracking, corner, cards, sample }) => (
          <button type="button" key={name} role="radio" aria-checked={name === chosen} title={description[locale]} onClick={() => onChange(name)}>
            <span className="theme-sample" aria-hidden>
              {[sample.light, sample.dark].map(({ background, card, line, text, accent }) => {
                const box = { background: cards === 'plain' ? 'transparent' : card, borderColor: cards === 'filled' || cards === 'plain' ? 'transparent' : line, borderBottomColor: cards === 'filled' ? 'transparent' : line, borderRadius: cards === 'plain' ? 0 : corner };
                return (
                  <span key={background} style={{ background, color: text }}>
                    <b style={{ fontFamily: familyOf(font), fontWeight: headingWeight, letterSpacing: headingTracking }}>Aa</b>
                    <i style={{ background: accent }} />
                    <em style={box} />
                    <em style={box} />
                  </span>
                );
              })}
            </span>
            {title[locale]}
          </button>
        ))}
      </div>
      <p className="note">{(themeList.find(({ name }) => name === chosen) ?? themeList[0]).description[locale]}</p>
    </>
  );
}

const ACCENTS = ['#1e5aa8', '#0f766e', '#2f7d32', '#a31621', '#c2410c', '#7c3aed', '#be185d', '#475569'];

/** A few colours that go with every theme */
export function AccentChoice({ value, onChange }: { value: string; onChange: (colour: string | undefined) => void }) {
  const { t } = useStudio();
  return (
    <div className="swatches">
      {ACCENTS.map((colour) => <button type="button" key={colour} aria-label={colour} aria-pressed={value.toLowerCase() === colour} style={{ background: colour }} onClick={() => onChange(colour)} />)}
      {value && <button type="button" className="quiet" onClick={() => onChange(undefined)}>{t('likeTheme')}</button>}
    </div>
  );
}
