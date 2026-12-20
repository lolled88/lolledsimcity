'use client';

// ---------------------------------------------------------------------------
// Help (WP-11): guida in gioco con tre schede — Controls (tasti e pannelli),
// Glossary (dizionario dei termini, cap. 201-211) e FAQ (domande strategiche,
// cap. 121-126). La ricerca filtra glossario e FAQ; le voci sono testi
// originali in inglese (src/game/glossary.ts). Si apre dal pannello Help in
// città e dal pulsante Help nella pagina delle regioni.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { searchFaq, searchGlossary } from '@/game/glossary';
import { CONTROLS } from '@/game/helpControls';
import { TUTORIAL_STEPS } from '@/game/tutorial';

export interface HelpPanelProps {
  /** avvia il tutorial guidato: se manca, il pulsante non si vede */
  onStartTutorial?: () => void;
  /** scheda iniziale */
  initialTab?: HelpTab;
}

export type HelpTab = 'controls' | 'glossary' | 'faq';

const TABS: { id: HelpTab; label: string }[] = [
  { id: 'controls', label: 'Controls' },
  { id: 'glossary', label: 'Glossary' },
  { id: 'faq', label: 'FAQ' },
];

export default function HelpPanel({ onStartTutorial, initialTab = 'controls' }: HelpPanelProps) {
  const [tab, setTab] = useState<HelpTab>(initialTab);
  const [query, setQuery] = useState('');
  const glossary = searchGlossary(query);
  const faq = searchFaq(query);
  const searching = tab === 'glossary' || tab === 'faq';

  return (
    <div className="flex min-h-0 flex-col text-[#3a2c1c]">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#c8b58a] pb-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            aria-pressed={tab === t.id}
            className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition ${tab === t.id ? 'border-[#8a6a3a] bg-[#e3d2ae] text-[#3a2c1c]' : 'border-[#c8b58a] bg-[#fbf4e2] text-[#5b3f1c] hover:bg-white/60'}`}
          >
            {t.label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1.5">
          {onStartTutorial && (
            <button
              onClick={onStartTutorial}
              className="rounded border border-[#a27a30] bg-gradient-to-b from-[#e3b64f] to-[#c9962f] px-2.5 py-1 text-[11px] font-semibold text-[#2a1e10] transition hover:from-[#eec464]"
            >
              ▶ Start tutorial ({TUTORIAL_STEPS.length} steps)
            </button>
          )}
        </div>
      </div>

      {searching && (
        <div className="mt-2 flex items-center gap-1.5">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={40}
            aria-label={tab === 'glossary' ? 'Search the glossary' : 'Search the FAQ'}
            placeholder={tab === 'glossary' ? 'Search the glossary…' : 'Search the FAQ…'}
            className="min-w-0 flex-1 rounded border border-[#c8b58a] bg-white/80 px-2 py-1 text-xs text-[#3a2c1c] outline-none focus:border-[#a27a30]"
          />
          {query && (
            <button onClick={() => setQuery('')} className="rounded border border-[#c8b58a] bg-[#fbf4e2] px-2 py-1 text-[10px] font-semibold text-[#5b3f1c] hover:bg-white/60">
              Clear
            </button>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto pt-2">
        {tab === 'controls' && (
          <>
            <dl className="space-y-1.5 text-xs">
              {CONTROLS.map(([keys, desc]) => (
                <div key={keys} className="flex items-start gap-3 rounded-lg border border-[#c8b58a] bg-[#fbf4e2] px-2.5 py-1.5">
                  <dt className="w-32 shrink-0 font-mono font-semibold text-[#5b3f1c]">{keys}</dt>
                  <dd className="text-[#4a3a26]">{desc}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 rounded-lg border border-[#c8b58a] bg-[#fbf4e2] px-2.5 py-1.5 text-[11px] leading-snug text-[#4a3a26]">
              <b>Secrets (hold Shift and type):</b> goldenkey (+10,000 §) · greencity (green rules, trash cleared, approval) ·
              boomtown (RCI subsidies +5,000 §) · calmharbor (no disasters for 480 days).
            </p>
            <p className="mt-2 rounded-lg border border-[#c8b58a] bg-[#fbf4e2] px-2.5 py-1.5 text-[11px] leading-snug text-[#4a3a26]">
              <b>Tutorial:</b> {TUTORIAL_STEPS.length} guided steps walk through a new city — roads, zones, power, water,
              services, finances, data maps and disasters — and end with the guided scenario First Steps.
            </p>
          </>
        )}

        {tab === 'glossary' && (
          <div className="space-y-1.5">
            <div className="text-[10px] text-[#6a5a3a]">{glossary.length} of {searchGlossary('').length} terms{query ? ` for “${query}”` : ''}</div>
            {glossary.length === 0 && (
              <div className="rounded-lg border border-dashed border-[#c8b58a] px-2.5 py-3 text-center text-[11px] text-[#6a5a3a]">
                No term matches “{query}”: try a shorter word.
              </div>
            )}
            {glossary.map((g) => (
              <div key={g.term} className="rounded-lg border border-[#c8b58a] bg-[#fbf4e2] px-2.5 py-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-bold text-[#5b3f1c]">{g.term}</span>
                  <span className="shrink-0 text-[10px] italic text-[#8a6a3a]">{g.short}</span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-[#4a3a26]">{g.text}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'faq' && (
          <div className="space-y-1.5">
            <div className="text-[10px] text-[#6a5a3a]">{faq.length} of {searchFaq('').length} questions{query ? ` for “${query}”` : ''}</div>
            {faq.length === 0 && (
              <div className="rounded-lg border border-dashed border-[#c8b58a] px-2.5 py-3 text-center text-[11px] text-[#6a5a3a]">
                No question matches “{query}”: try a shorter word or open the Advisors panel in the city.
              </div>
            )}
            {faq.map((f) => (
              <div key={f.id} className="rounded-lg border border-[#c8b58a] bg-[#fbf4e2] px-2.5 py-1.5">
                <div className="text-[9px] font-bold uppercase tracking-wide text-[#8a6a3a]">{f.topic}</div>
                <div className="mt-0.5 text-xs font-bold text-[#5b3f1c]">{f.question}</div>
                <p className="mt-0.5 text-[11px] leading-snug text-[#4a3a26]">{f.answer}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
