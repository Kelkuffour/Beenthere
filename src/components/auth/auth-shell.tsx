import type { ReactNode } from 'react';
import { authConfigured } from '@/lib/public-env';
import { Notice } from '../ui/misc';

export function AuthShell({ title, intro, children, footer }: { title: string; intro: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="wrap grid gap-12 py-10 md:grid-cols-[1fr_minmax(0,26rem)] md:py-16 lg:gap-24">
      <div className="hidden md:block">
        <p className="font-display text-[2.6rem] leading-[1.05] tracking-[-0.02em] text-ink lg:text-[3.4rem]">
          The places people <em className="text-laterite">actually</em> went —<br />photographed, priced and reviewed by them.
        </p>
        <p className="mt-6 max-w-md text-ink-soft">Every place has one profile. Every photo is from a real visit. No paid listings.</p>
      </div>
      <div>
        <h1 className="display-lg">{title}</h1>
        <p className="mt-2 mb-8 text-ink-soft">{intro}</p>
        {authConfigured ? children : <Notice tone="warning">Accounts aren’t configured on this server yet. Set the Supabase environment variables (see README) to enable sign-in.</Notice>}
        {footer ? <div className="mt-8 border-t border-line pt-5 text-sm text-ink-soft">{footer}</div> : null}
      </div>
    </div>
  );
}
