import { useEffect } from 'react';
import type { Task } from '../../api/types';

// Клавиши: ↑/↓ по списку, Enter — к главной кнопке карточки, Esc — закрыть, «/» — поиск.
export function useKeys(list: Task[], selId: string | null, choose: (id: string) => void, close: () => void) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const typing = (e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT';
      if (e.key === '/' && !typing) { e.preventDefault(); document.getElementById('q')?.focus(); return; }
      if (e.key === 'Escape') { close(); return; }
      if (typing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!list.length) return;
        e.preventDefault();
        let i = list.findIndex((t) => t.id === selId);
        i = e.key === 'ArrowDown' ? Math.min(list.length - 1, i + 1) : Math.max(0, i - 1);
        const t = list[i];
        if (t) { choose(t.id); requestAnimationFrame(() => (document.querySelector(`tr[data-id="${t.id}"]`) as HTMLElement | null)?.focus()); }
      }
      if (e.key === 'Enter' && (e.target as HTMLElement).closest('tr[data-id]')) {
        (document.querySelector('.card .btn.main:not(:disabled)') as HTMLElement | null)?.focus();
      }
    }
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [list, selId, choose, close]);
}
