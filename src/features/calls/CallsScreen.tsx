import { useState } from 'react';
import { admin } from '../../api/admin';
import { errorText } from '../../api/errors';
import { stek } from '../../api/stek';
import { useLoad } from '../../app/useLoad';
import { Toast, useToast } from '../../ui/Toast';
import { Hints } from './Hints';
import { RouteCodes } from './RouteCodes';
import { Rules } from './Rules';
import { Topics } from './Topics';

type Tab = 'topics' | 'routes' | 'hints' | 'rules';
const TABS: [Tab, string][] = [['topics', 'Темы'], ['routes', 'Кому передали'], ['hints', 'Сокращения'], ['rules', 'Правила']];

async function loadAll() {
  const [topics, unknown, routes, hints, settings, workTypes, services] = await Promise.all([
    stek.topics(), stek.unknown(), stek.routes(), stek.hints(), stek.settings(), admin.workTypes(), admin.services(),
  ]);
  return { topics, unknown, routes, hints, settings, workTypes: workTypes.filter((w) => !w.notification), allTypes: workTypes, services };
}

// «Звонки СТЭК» (администратор): как звонок из СТЭК становится заявкой — вид работ, служба, уточнение, правила.
// Каждый словарь ядро заменяет целиком; после сохранения экран перечитывает его из ядра.
export function CallsScreen() {
  const data = useLoad(loadAll);
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('topics');
  const [gen, setGen] = useState(0);
  const saved = (t: string) => { toast.say(t); void data.reload().then(() => setGen((g) => g + 1)); };
  const d = data.data;
  const open = d?.unknown.filter((u) => !d.topics.some((t) => t.topicCode === u.topicCode)).length ?? 0;
  return (
    <div className="body">
      <div className="content">
        <div className="mainc wide">
          {data.error != null && <div className="err" role="alert"><span>{errorText(data.error)}</span></div>}
          <div className="box">
            <div className="tabs" role="tablist" aria-label="Звонки СТЭК">
              {TABS.map(([k, t]) => (
                <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                  {t}{k === 'topics' && open > 0 && <i className="hot">{open}</i>}
                </button>
              ))}
            </div>
          </div>
          {d && tab === 'topics' && <Topics key={gen} saved={d.topics} unknown={d.unknown} types={d.allTypes} onSaved={saved} />}
          {d && tab === 'routes' && <RouteCodes key={gen} saved={d.routes} services={d.services} onSaved={saved} />}
          {d && tab === 'hints' && <Hints key={gen} saved={d.hints} types={d.workTypes} onSaved={saved} />}
          {d && tab === 'rules' && <Rules key={gen} saved={d.settings} onSaved={saved} />}
        </div>
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
