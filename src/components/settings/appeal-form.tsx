'use client';

import { useState, useTransition } from 'react';
import { appealAction } from '@/app/actions/governance';
import { Textarea, FormError } from '../ui/field';
import { Button } from '../ui/button';

export function AppealForm({ actionId }: { actionId?: string }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  if (done) return <p role="status" className="text-sm text-success">Appeal sent. A moderator will review it.</p>;
  if (!open) return <button type="button" className="link text-sm" onClick={() => setOpen(true)}>Appeal this decision</button>;
  return (
    <form className="mt-2 max-w-xl space-y-3" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const r = await appealAction({ moderationActionId: actionId, message });
        if (r.ok) setDone(true); else setError(r.fieldErrors?.message ?? r.error);
      });
    }}>
      <label htmlFor={`appeal-${actionId ?? 'general'}`} className="text-sm font-medium">Why should this be reconsidered?</label>
      <Textarea id={`appeal-${actionId ?? 'general'}`} value={message} onChange={(e) => setMessage(e.target.value)} minLength={20} maxLength={2000} />
      <FormError message={error} />
      <Button type="submit" size="sm" pending={pending}>Send appeal</Button>
    </form>
  );
}
