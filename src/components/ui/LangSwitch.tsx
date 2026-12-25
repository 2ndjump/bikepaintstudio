import { useUIStore, type Lang } from '../../state/uiStore';

const LANGS: Lang[] = ['de', 'en'];

/** DE/EN switch, on the start page and in the toolbar. */
export function LangSwitch() {
  const lang = useUIStore((s) => s.lang);
  const setLang = useUIStore((s) => s.setLang);
  return (
    <div className="m3-segmented" role="group">
      {LANGS.map((l) => (
        <button key={l} type="button" onClick={() => setLang(l)} className={`m3-seg ${lang === l ? 'm3-seg-active' : ''}`}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
