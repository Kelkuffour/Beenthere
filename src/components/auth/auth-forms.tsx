'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { magicLinkAction, newPasswordAction, resetRequestAction, signInAction, signUpAction, type AuthState } from '@/app/actions/auth';
import { Field, Input, Checkbox, FormError, describedBy } from '../ui/field';
import { Button } from '../ui/button';
import { Notice } from '../ui/misc';

function Email({ state }: { state: AuthState }) {
  const e = state.fieldErrors?.email;
  return (
    <Field label="Email" htmlFor="email" error={e}>
      <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} aria-invalid={!!e} aria-describedby={describedBy('email', { error: e })} />
    </Field>
  );
}

export function SignInForm({ next, initialMode = 'password' }: { next: string; initialMode?: 'password' | 'link' | 'reset' }) {
  const [mode, setMode] = useState(initialMode);
  const [pw, pwAction, pwPending] = useActionState(signInAction, {});
  const [ml, mlAction, mlPending] = useActionState(magicLinkAction, {});
  const [rs, rsAction, rsPending] = useActionState(resetRequestAction, {});

  if (mode === 'link') {
    return ml.notice ? <Notice tone="success">{ml.notice}</Notice> : (
      <form action={mlAction} className="space-y-5">
        <input type="hidden" name="next" value={next} />
        <Email state={ml} />
        <FormError message={ml.error} />
        <Button type="submit" size="lg" className="w-full" pending={mlPending}>Email me a sign-in link</Button>
        <button type="button" className="link text-sm" onClick={() => setMode('password')}>Use a password instead</button>
      </form>
    );
  }
  if (mode === 'reset') {
    return rs.notice ? <Notice tone="success">{rs.notice}</Notice> : (
      <form action={rsAction} className="space-y-5">
        <Email state={rs} />
        <FormError message={rs.error} />
        <Button type="submit" size="lg" className="w-full" pending={rsPending}>Send reset link</Button>
        <button type="button" className="link text-sm" onClick={() => setMode('password')}>Back to sign in</button>
      </form>
    );
  }
  const pe = pw.fieldErrors?.password;
  return (
    <form action={pwAction} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      <Email state={pw} />
      <Field label="Password" htmlFor="password" error={pe}>
        <Input id="password" name="password" type="password" autoComplete="current-password" required aria-invalid={!!pe} />
      </Field>
      <FormError message={pw.error} />
      <Button type="submit" size="lg" className="w-full" pending={pwPending}>Sign in</Button>
      <div className="flex flex-wrap justify-between gap-3 text-sm">
        <button type="button" className="link" onClick={() => setMode('link')}>Email me a link instead</button>
        <button type="button" className="link text-ink-soft" onClick={() => setMode('reset')}>Forgot password?</button>
      </div>
    </form>
  );
}

export function SignUpForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signUpAction, {});
  if (state.notice) return <Notice tone="success">{state.notice}</Notice>;
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      <Email state={state} />
      <Field label="Username" htmlFor="username" error={fe.username} hint="Shown on your contributions. Letters, numbers and underscores.">
        <Input id="username" name="username" autoComplete="username" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}" defaultValue={state.values?.username}
          aria-invalid={!!fe.username} aria-describedby={describedBy('username', { hint: 1, error: fe.username })} />
      </Field>
      <Field label="Password" htmlFor="password" error={fe.password} hint="At least 10 characters.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} aria-invalid={!!fe.password} aria-describedby={describedBy('password', { hint: 1, error: fe.password })} />
      </Field>
      <div>
        <Checkbox name="acceptTerms" label={<>I agree to the <Link className="link" href="/terms" target="_blank">terms</Link> and <Link className="link" href="/guidelines" target="_blank">community guidelines</Link>, and I’ve read the <Link className="link" href="/privacy" target="_blank">privacy notice</Link>.</>} />
        {fe.acceptTerms ? <p role="alert" className="mt-1 text-xs text-danger">{fe.acceptTerms}</p> : null}
      </div>
      <FormError message={state.error} />
      <Button type="submit" size="lg" className="w-full" pending={pending}>Create account</Button>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(newPasswordAction, {});
  return (
    <form action={action} className="space-y-5">
      <Field label="New password" htmlFor="password" error={state.fieldErrors?.password} hint="At least 10 characters.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} />
      </Field>
      <FormError message={state.error} />
      <Button type="submit" size="lg" className="w-full" pending={pending}>Save password</Button>
    </form>
  );
}
