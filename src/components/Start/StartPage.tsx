import type { ReactNode } from 'react';
import { useUIStore } from '../../state/uiStore';
import { useT } from '../../i18n/useT';
import { LangSwitch } from '../ui/LangSwitch';
import { Spinner } from '../ui/Spinner';

const ASSETS = `${import.meta.env.BASE_URL}assets/`;

/**
 * The start page over the studio (`children`): a softly blurred video of the templates
 * (scripts/render-intro-video.mjs) and a floating card that starts the studio.
 * The studio already loads underneath; starting fades the video out while the
 * live camera flies to the start view (Viewport/IntroFlight). `?start=0` (or `#studio`) in the
 * URL skips it all.
 */
export function StartPage({ children }: { children: ReactNode }) {
  const intro = useUIStore((s) => s.intro);
  const setIntro = useUIStore((s) => s.setIntro);
  const t = useT();
  const done = intro === 'studio';
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Phones held upright get a small file with just the part of the picture they show.
  const phone = window.matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 600px)').matches;
  return (
    <>
      <div className="h-full w-full" data-intro={done ? undefined : intro} inert={!done}>
        {children}
      </div>
      {!done && (
        <div className={`start-page ${intro === 'flight' ? 'start-page-leaving' : ''}`}>
          <video src={`${ASSETS}${phone ? 'intro-phone' : 'intro'}.mp4`} poster={`${ASSETS}intro.webp`} autoPlay={!still} muted loop playsInline aria-hidden="true" />
          <div className="start-float">
            <main className="glass start-card">
              <h1>
                <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="Bike Paint Studio" width={190} height={171} />
              </h1>
              <p>{t('startTagline')}</p>
              <button type="button" className="m3-btn m3-btn-accent" disabled={intro !== 'start'} autoFocus onClick={() => setIntro('starting')}>
                {intro === 'start' ? t('startStudio') : <Spinner size={18} />}
              </button>
            </main>
          </div>
          <div className="glass start-lang">
            <LangSwitch />
          </div>
        </div>
      )}
    </>
  );
}
