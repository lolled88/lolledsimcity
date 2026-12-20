'use client';

// ---------------------------------------------------------------------------
// Tutorial guidato (WP-11, pp. 9-23): undici passi in città che evidenziano
// il controllo vero (palette, barra velocità, Budget, mappe dati, Emergency)
// con una scheda e i pulsanti Back / Next / Skip. L'avanzamento resta nel
// browser (localStorage, vedi src/game/tutorial.ts); l'ultimo passo propone
// lo scenario guidato First Steps.
// ---------------------------------------------------------------------------

import { useEffect, useState } from 'react';
import {
  TUTORIAL_SCENARIO_ID, TUTORIAL_STEPS, finishTutorial, readTutorial, skipTutorial, tutorialStep, writeTutorial,
} from '@/game/tutorial';

export interface TutorialGuideProps {
  /** chiude il tutorial (finito o saltato) */
  onClose: () => void;
  /** avvia lo scenario guidato First Steps */
  onStartScenario: (id: string) => void;
}

interface Box { left: number; top: number; width: number; height: number }

export default function TutorialGuide({ onClose, onStartScenario }: TutorialGuideProps) {
  const [step, setStep] = useState(() => readTutorial().step);
  const [box, setBox] = useState<Box | null>(null);
  const cur = tutorialStep(step);
  const last = step >= TUTORIAL_STEPS.length - 1;

  // posizione del controllo da evidenziare (aggiornata al cambio di passo e al ridimensionamento)
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = requestAnimationFrame(() => {
        if (!cur.target) { setBox(null); return; }
        const el = document.querySelector(cur.target);
        if (!el) { setBox(null); return; }
        const r = el.getBoundingClientRect();
        setBox({ left: r.left, top: r.top, width: r.width, height: r.height });
      });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
    };
  }, [cur.target]);

  const finish = () => {
    // tour finito: done e si riparte dal primo passo
    writeTutorial(finishTutorial());
    onClose();
  };
  const skip = () => {
    // tour saltato: done, non riappare da solo (Start tutorial riparte dal passo 1)
    writeTutorial(skipTutorial({ done: false, step }));
    onClose();
  };
  const next = () => {
    if (last) { finish(); return; }
    const n = step + 1;
    setStep(n);
    writeTutorial({ done: false, step: n });
  };
  const back = () => {
    if (step <= 0) return;
    const n = step - 1;
    setStep(n);
    writeTutorial({ done: false, step: n });
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-[60]">
      {box && (
        <div
          className="absolute rounded-lg border-2 border-[#ffe07a] shadow-[0_0_0_9999px_rgba(4,10,24,0.55),0_0_18px_rgba(255,224,122,0.8)] transition-all duration-200"
          style={{ left: box.left - 4, top: box.top - 4, width: box.width + 8, height: box.height + 8 }}
        />
      )}
      {!box && <div className="absolute inset-0 bg-[#040a18]/55" />}
      <div className="pointer-events-auto absolute left-1/2 top-16 w-[min(92%,27rem)] -translate-x-1/2 rounded-xl border-2 border-[#d8a52a] bg-[#f7eed8] p-3 text-[#3a2c1c] shadow-[0_10px_30px_rgba(0,0,0,0.6)]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-[#5b3f1c]">🎓 Tutorial · {cur.title}</span>
          <span className="shrink-0 rounded bg-[#1b2852]/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
            {step + 1} / {TUTORIAL_STEPS.length}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-snug text-[#4a3a26]">{cur.text}</p>
        <div className="mt-2 flex items-center gap-1">
          {TUTORIAL_STEPS.map((s, i) => (
            <span
              key={s.id}
              className={`h-1.5 flex-1 rounded-full ${i === step ? 'bg-[#c9962f]' : i < step ? 'bg-[#8a6a3a]/60' : 'bg-[#c8b58a]'}`}
            />
          ))}
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <button
            onClick={skip}
            className="rounded border border-[#c8b58a] bg-[#fbf4e2] px-2.5 py-1 text-[11px] font-semibold text-[#5b3f1c] transition hover:bg-white/60"
          >
            Skip tour
          </button>
          <div className="flex items-center gap-1.5">
            {last && (
              <button
                onClick={() => {
                  writeTutorial(finishTutorial());
                  onClose();
                  onStartScenario(TUTORIAL_SCENARIO_ID);
                }}
                className="rounded border border-[#a27a30] bg-gradient-to-b from-[#e3b64f] to-[#c9962f] px-2.5 py-1 text-[11px] font-semibold text-[#2a1e10] transition hover:from-[#eec464]"
              >
                ▶ Try First Steps
              </button>
            )}
            <button
              onClick={back}
              disabled={step === 0}
              className="rounded border border-[#c8b58a] bg-[#fbf4e2] px-2.5 py-1 text-[11px] font-semibold text-[#5b3f1c] transition hover:bg-white/60 disabled:opacity-40"
            >
              ← Back
            </button>
            <button
              onClick={next}
              className="rounded border border-[#a27a30] bg-gradient-to-b from-[#e3b64f] to-[#c9962f] px-3 py-1 text-[11px] font-semibold text-[#2a1e10] transition hover:from-[#eec464]"
            >
              {last ? 'Finish' : 'Next →'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
