import { useState } from 'react';
import { admin } from '../../api/admin';
import { errorText } from '../../api/errors';
import { KIND } from '../../api/staff';
import { standIns, type Responsible, type ResponsiblePerson } from '../../api/standIns';
import type { Person } from '../../api/types';
import type { Can } from '../../app/rights';
import { useLoad } from '../../app/useLoad';
import { Toast, useToast } from '../../ui/Toast';
import { ServiceCard } from './ServiceCard';

async function load(can: Can) {
  const [services, people] = await Promise.all([admin.services(), can('people.view') ? admin.people() : Promise.resolve<Person[]>([])]);
  // По одному запросу на службу: их единицы, и каждая отвечает за себя.
  const now = await Promise.all(services.map((s) => standIns.responsible(s.id).catch(() => null)));
  return { people, rows: services.map((service, i) => ({ service, now: now[i] ?? null })) };
}

const away = (p: ResponsiblePerson): string => (p.available ? '' : p.reason === 'offline' ? 'не на связи' : (KIND[p.reason as keyof typeof KIND] ?? 'отсутствует').toLowerCase());

function Names({ list, none }: { list: ResponsiblePerson[]; none: string }) {
  if (!list.length) return <span className="dim">{none}</span>;
  return <>{list.map((p) => <div key={p.personId}>{p.personName}{away(p) && <span className="gap"> · {away(p)}</span>}{p.automatic && <span className="dim"> · по порядку</span>}</div>)}</>;
}

// Кто примет работу прямо сейчас. Никого — работы ждут, решать тому, кто назначает замещения.
function Accepts({ now }: { now: Responsible }) {
  const free = now.acceptors.filter((p) => p.available);
  return free.length ? <>{free.map((p) => <div key={p.personId}>{p.personName}</div>)}</> : <span className="badge b-need">Принять некому</span>;
}

/** «Замещения»: кто отвечает за каждую службу сейчас, кто замещает начальника и кому поручена приёмка. */
export function StandInsScreen({ can }: { can: Can }) {
  const data = useLoad(() => load(can), 60_000);
  const toast = useToast();
  const [sel, setSel] = useState<string | null>(null);
  const d = data.data;
  const service = d?.rows.find((r) => r.service.id === sel)?.service;
  return (
    <div className="body">
      <div className="content">
        <div className="mainc">
          {data.error != null && <div className="err" role="alert"><span>{errorText(data.error)}</span><button className="btn sm" onClick={() => void data.reload()}>Повторить</button></div>}
          <div className="box">
            <h1 className="h">Замещения</h1>
            <table aria-label="Кто отвечает за службы">
              <thead><tr><th>Служба</th><th>Начальник</th><th>Замещает</th><th>Примет работу сейчас</th></tr></thead>
              <tbody>
                {!d ? <tr><td colSpan={4}><div className="empty">Загрузка…</div></td></tr> : d.rows.map(({ service: s, now }) => (
                  <tr key={s.id} className={s.id === sel ? 'on' : ''} onClick={() => setSel(s.id)}>
                    <td><button className="lnk" onClick={() => setSel(s.id)}>{s.title}</button></td>
                    {now ? <><td><Names list={now.chiefs} none="не назначен" /></td><td><Names list={now.deputies} none="никто" /></td><td><Accepts now={now} /></td></>
                      : <td colSpan={3} className="dim">Не загрузилось</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        {service && <ServiceCard key={service.id} service={service} people={d?.people ?? []} can={can} onClose={() => setSel(null)} onChanged={(t) => { toast.say(t); void data.reload(); }} />}
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
