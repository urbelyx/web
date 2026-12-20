import { useState } from 'react';
import { admin } from '../../api/admin';
import type { JobState } from '../../api/power';
import { useLoad } from '../../app/useLoad';
import { Toast, useToast } from '../../ui/Toast';
import { Candidates } from './Candidates';
import { Jobs } from './Jobs';

type Tab = 'cutoff' | 'restore' | JobState;
const TABS: [Tab, string][] = [['cutoff', 'Можно отключить'], ['restore', 'Нужно подключить'], ['open', 'В работе'], ['reported', 'Внести в СТЭК'], ['entered', 'Внесено']];

// «Свет должникам» (power.manage): кому можно отключить, кому вернуть, и выданные задачи ЖЭУ.
export function PowerScreen() {
  const [tab, setTab] = useState<Tab>('cutoff');
  const [svc, setSvc] = useState('');
  const [offset, setOffset] = useState(0);
  const services = useLoad(admin.services);
  const toast = useToast();
  const cand = tab === 'cutoff' || tab === 'restore';
  return (
    <div className="body">
      <div className="top">
        {cand && <select className="sel" aria-label="Участок" value={svc} onChange={(e) => { setSvc(e.target.value); setOffset(0); }}>
          <option value="">Все участки</option>
          {services.data?.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>}
        <p className="dim">Жителю ничего не отправляется. Результат вносите в СТЭК сами.</p>
      </div>
      <div className="content">
        <div className="mainc wide">
          <div className="box">
            <div className="tabs" role="tablist" aria-label="Свет должникам">
              {TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setOffset(0); }}>{t}</button>)}
            </div>
            {cand ? <Candidates key={`${tab}:${svc}:${offset}`} kind={tab} serviceId={svc} offset={offset} onGo={setOffset} onDone={toast.say} />
              : <Jobs key={tab} state={tab} onDone={toast.say} />}
          </div>
        </div>
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
