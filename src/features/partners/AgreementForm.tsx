import { useState } from 'react';
import { houses, type HouseRef } from '../../api/admin';
import { partners, type AgreementInput, type Partner } from '../../api/partners';
import type { Service, WorkType } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';

const two = (n: number) => String(n).padStart(2, '0');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };

function HouseList({ picked, onChange }: { picked: HouseRef[]; onChange: (h: HouseRef[]) => void }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<HouseRef[] | null>(null);
  const r = useRun();
  const rest = found?.filter((h) => !picked.some((p) => p.id === h.id)).slice(0, 8);
  return (
    <div className="pickhouse">
      <div className="row2"><input aria-label="Адрес дома" placeholder="Улица и дом" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="btn sm" disabled={r.busy || q.trim().length < 2} onClick={() => void r.run(async () => setFound(await houses.find(q.trim())), () => undefined)}>Найти</button></div>
      {r.error && <small className="t-late">{r.error}</small>}
      {rest && <div className="opts">{rest.length ? rest.map((h) => <button key={h.id} type="button" className="opt" onClick={() => onChange([...picked, h])}>{h.addressText}</button>) : <span className="dim">Домов не найдено.</span>}</div>}
      {picked.map((h) => <div className="picked" key={h.id}>{h.addressText}<button type="button" className="lnk" onClick={() => onChange(picked.filter((x) => x.id !== h.id))}>Убрать</button></div>)}
    </div>
  );
}

function WorkTypes({ all, picked, onChange }: { all: WorkType[]; picked: string[] | null; onChange: (v: string[] | null) => void }) {
  return (
    <>
      <label className="chk"><input type="checkbox" checked={picked === null} onChange={(e) => onChange(e.target.checked ? null : [])} /> Все виды работ</label>
      {picked && <div className="chks">{all.map((w) => <label key={w.id}><input type="checkbox" checked={picked.includes(w.id)} onChange={(e) => onChange(e.target.checked ? [...picked, w.id] : picked.filter((x) => x !== w.id))} /> {w.title}</label>)}</div>}
    </>
  );
}

const OURS = 'ours';

interface Props { list: Partner[]; services: Service[]; workTypes: WorkType[]; onSaved: (t: string) => void; onBack: () => void }

export function AgreementForm({ list, services, workTypes, onSaved, onBack }: Props) {
  const [v, setV] = useState<AgreementInput>({ partnerId: '', performer: 'partner', houses: 'partner', basis: '', validFrom: today(), validTo: null, emergencyOnly: false, referralAllowed: false });
  const [picked, setPicked] = useState<HouseRef[]>([]);
  const [works, setWorks] = useState<string[] | null>(null);
  const r = useRun();
  const set = (x: Partial<AgreementInput>) => setV({ ...v, ...x });
  const ours = v.partnerId === null;
  const us = v.performer === 'us';
  const ok = (ours ? !!v.serviceId : !!v.partnerId) && !!v.basis.trim() && !!v.validFrom && (v.houses !== 'listed' || picked.length > 0) && (works === null || works.length > 0) && (!v.validTo || v.validTo >= v.validFrom);
  const save = () => r.run(() => partners.agree({
    ...v, basis: v.basis.trim(), workTypeIds: works, referralAllowed: !us && v.referralAllowed,
    ...(us ? { serviceId: v.serviceId ?? null } : { serviceId: undefined }), ...(v.houses === 'listed' ? { houseIds: picked.map((h) => h.id) } : {}),
  }), () => onSaved('Договорённость записана'));
  return (
    <div className="form pform">
      <label>Организация<select value={v.partnerId ?? OURS} onChange={(e) => set(e.target.value === OURS ? { partnerId: null, performer: 'us', houses: 'listed', referralAllowed: false } : { partnerId: e.target.value, ...(ours ? { performer: 'partner', serviceId: null, houses: 'partner' } : {}) })}><option value="">Выберите</option><option value={OURS}>Наша организация, свои дома</option>{list.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
      {!ours && <label>Кто делает работу<select value={v.performer} onChange={(e) => set({ performer: e.target.value as AgreementInput['performer'], houses: 'partner' })}><option value="partner">Эта организация</option><option value="us">Наша служба на её домах</option></select></label>}
      {us && <label>Наша служба<select value={v.serviceId ?? ''} onChange={(e) => set({ serviceId: e.target.value || null })}><option value="">{ours ? 'Выберите' : 'участок, указанный у дома'}</option>{services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
      <label>На каких домах<select value={v.houses} onChange={(e) => set({ houses: e.target.value as AgreementInput['houses'] })}>{!ours && <option value="partner">Все дома этой организации</option>}{(ours || !us) && <option value="own">Все наши дома</option>}<option value="listed">Дома по списку</option></select></label>
      {v.houses === 'listed' && <HouseList picked={picked} onChange={setPicked} />}
      <WorkTypes all={workTypes} picked={works} onChange={setWorks} />
      <label className="chk"><input type="checkbox" checked={v.emergencyOnly} onChange={(e) => set({ emergencyOnly: e.target.checked, referralAllowed: false })} /> Только аварии</label>
      {!us && !v.emergencyOnly && <label className="chk"><input type="checkbox" checked={v.referralAllowed} onChange={(e) => set({ referralAllowed: e.target.checked })} /> Принимает обращения, которые мы передаём</label>}
      <div className="two">
        <label>Действует с<input type="date" value={v.validFrom} onChange={(e) => set({ validFrom: e.target.value })} /></label>
        <label>По, если есть срок<input type="date" min={v.validFrom} value={v.validTo ?? ''} onChange={(e) => set({ validTo: e.target.value || null })} /></label>
      </div>
      <label>Основание<input maxLength={500} placeholder="Договор, письмо, с кем и когда договорились" value={v.basis} onChange={(e) => set({ basis: e.target.value })} /></label>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row2"><button className="btn sm main" disabled={!ok || r.busy} onClick={() => void save()}>Записать</button><button className="btn sm" onClick={onBack}>Отмена</button></div>
    </div>
  );
}
