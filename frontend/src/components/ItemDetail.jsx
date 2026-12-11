import { ABILITIES } from "@/data/rules";
import { fmt, mod } from "@/lib/charcalc";
import { useL } from "@/lib/i18n";

export function ItemDetail({ item }) {
  const { L, N } = useL();
  const val = (v) => (Array.isArray(v) ? (Array.isArray(v[0]) ? v.map(N).join(", ") : N(v)) : v);
  return (
    <div data-testid="item-detail" className="space-y-4">
      {item.image && <img src={item.image} alt={N(item.n)} className="gv-icon mx-auto aspect-square w-64 max-w-full rounded-xl border border-amber-400/30 object-cover shadow-lg" data-testid="item-image" />}
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-2xl text-amber-100">{N(item.n)}</h3>
          {item.homebrew && <span className="chip chip-on">Homebrew</span>}
        </div>
        <div className="eyebrow mt-1">{item.sub}{item.n[0] !== item.n[1] ? ` · ${item.n[0]}` : ""}</div>
      </div>
      {item.abilities && (
        <div className="grid grid-cols-6 gap-2">
          {ABILITIES.map(([k, en, itn], i) => (
            <div key={k} className="rounded-md border bg-background/60 py-2 text-center">
              <div className="eyebrow">{L(en, itn).slice(0, 3)}</div>
              <div className="font-mono text-lg">{item.abilities[i]}</div>
              <div className="font-mono text-xs text-amber-400">{fmt(mod(item.abilities[i]))}</div>
            </div>
          ))}
        </div>
      )}
      {item.rows.length > 0 && (
        <dl className="divide-y rounded-md border">
          {item.rows.map(([en, itn, v]) => (
            <div key={en} className="grid grid-cols-3 gap-3 px-3 py-2 text-sm">
              <dt className="text-muted-foreground">{L(en, itn)}</dt>
              <dd className="col-span-2 whitespace-pre-line">{val(v)}</dd>
            </div>
          ))}
        </dl>
      )}
      {N(item.desc) && <p className="whitespace-pre-line text-sm leading-relaxed text-slate-300" data-testid="item-desc">{N(item.desc)}</p>}
    </div>
  );
}
