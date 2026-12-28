import { useState } from 'react';
import { unparsed, type UnparsedMessage } from '../../api/unparsed';
import type { Can } from '../../app/rights';
import { useLoad } from '../../app/useLoad';

/** Неразобранные сообщения жителей и то из них, по которому сейчас заводят заявку. onStart — открыть форму новой заявки. */
export function useUnparsed(can: Can, onStart: () => void) {
  const data = useLoad(unparsed.list, 15_000, can('tasks.assign') || can('settings.manage'));
  const [from, setFrom] = useState<UnparsedMessage | null>(null);
  const start = (m: UnparsedMessage) => { setFrom(m); onStart(); };
  return { data, from, forget: () => setFrom(null), onTask: can('tasks.create') && can('tasks.assign') ? start : undefined };
}
