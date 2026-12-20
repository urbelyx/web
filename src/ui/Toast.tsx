import { useCallback, useRef, useState } from 'react';

export interface ToastApi { msg: { text: string; id?: string } | null; say: (text: string, id?: string) => void }

export function useToast(): ToastApi {
  const [msg, setMsg] = useState<ToastApi['msg']>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = useCallback((text: string, id?: string) => {
    setMsg({ text, id });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 8000);
  }, []);
  return { msg, say };
}

export function Toast({ t, onOpen }: { t: ToastApi; onOpen: (id: string) => void }) {
  if (!t.msg) return null;
  const { text, id } = t.msg;
  return (
    <div className="toast" role="status">
      {text}
      {id && <button onClick={() => onOpen(id)}>Открыть</button>}
    </div>
  );
}
