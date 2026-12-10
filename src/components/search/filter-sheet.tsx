'use client';

import { useRef, type ReactNode } from 'react';
import { buttonClass } from '../ui/button';
import { IconClose, IconFilter } from '../icons';

/**
 * Filters live in a sheet: a bottom sheet on phones, a side drawer from md up.
 * The form inside is a plain GET form rendered on the server.
 */
export function FilterSheet({ count, children, title = 'Filters' }: { count: number; children: ReactNode; title?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className={buttonClass('secondary', 'sm', count ? 'border-ink' : undefined)} aria-haspopup="dialog">
        <IconFilter size={17} />Filters{count ? <span className="grid size-5 place-items-center rounded-[5px] bg-ink text-[11px] font-semibold text-canvas tabular">{count}</span> : null}
      </button>
      <dialog ref={ref} aria-labelledby="filter-title"
        onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
        className="sheet sheet-side fixed inset-x-0 top-auto bottom-0 max-h-[88dvh] w-full rounded-t-panel md:inset-y-0 md:right-0 md:left-auto md:h-dvh md:max-h-none md:w-[26rem] md:rounded-none md:rounded-l-panel">
        <div className="flex h-full max-h-[inherit] flex-col">
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <h2 id="filter-title" className="display-sm">{title}</h2>
            <button type="button" onClick={() => ref.current?.close()} className="grid size-11 place-items-center rounded-control hover:bg-sunken" aria-label="Close filters"><IconClose size={18} /></button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </div>
      </dialog>
    </>
  );
}
