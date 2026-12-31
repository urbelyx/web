import { stek } from '../../api/stek';
import { useLoad } from '../../app/useLoad';
import { aiTrouble } from './aiTrouble';

/** Администратору на любом экране: в «Возможности» он заходит редко, а лимит продлевать надо заранее. */
export function AiBanner({ onOpen }: { onOpen: () => void }) {
  const { data } = useLoad(stek.aiStatus, 5 * 60_000);
  const text = data && aiTrouble(data);
  if (!text) return null;
  return <div className="note aibar" role="status"><span>{text}</span><button className="btn sm" onClick={onOpen}>Подробнее</button></div>;
}
