/** Основание назначения: попадает в журнал, поэтому без личных подробностей. */
export function Reason({ value, set, optional }: { value: string; set: (x: string) => void; optional?: boolean }) {
  return <label>Основание{optional ? ' (можно не указывать)' : ''}<input value={value} maxLength={200} placeholder="приказ или распоряжение, без личных подробностей" onChange={(e) => set(e.target.value)} /></label>;
}
