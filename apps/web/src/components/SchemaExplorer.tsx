import type { NormalizedContractSpec } from "@soroban-upgrade-guard/core";

interface SchemaExplorerProps {
  fromSpec: NormalizedContractSpec;
  toSpec: NormalizedContractSpec;
}

function SpecColumn({
  title,
  spec,
}: {
  title: string;
  spec: NormalizedContractSpec;
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {title}
        </div>
        <div className="mt-0.5 truncate font-mono text-xs text-violet-300">
          {spec.sourceLabel}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          ["Funcs", spec.functions.length],
          ["Structs", spec.structs.length],
          ["Unions", spec.unions.length],
          ["Enums", spec.enums.length + spec.errorEnums.length],
        ].map(([label, count]) => (
          <div
            key={String(label)}
            className="rounded-lg border border-slate-800 bg-slate-950/60 p-2"
          >
            <div className="text-base font-bold text-white">{count}</div>
            <div className="text-[10px] text-slate-400">{label}</div>
          </div>
        ))}
      </div>

      <div className="max-h-64 space-y-2 overflow-y-auto pr-1 font-mono text-[11px]">
        {spec.structs.map((s) => (
          <div
            key={s.name}
            className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-slate-300"
          >
            <span className="text-cyan-300">struct</span> {s.name} {"{"}{" "}
            {s.fields.map((f) => `${f.name}: ${f.type}`).join(", ")} {"}"}
          </div>
        ))}
        {spec.unions.map((u) => (
          <div
            key={u.name}
            className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-slate-300"
          >
            <span className="text-amber-300">union</span> {u.name} {"{"}{" "}
            {u.cases
              .map((c) =>
                c.kind === "void" ? c.name : `${c.name}(${c.types.join(", ")})`
              )
              .join(" | ")}{" "}
            {"}"}
          </div>
        ))}
        {spec.enums.map((e) => (
          <div
            key={e.name}
            className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-slate-300"
          >
            <span className="text-emerald-300">enum</span> {e.name} {"{"}{" "}
            {e.cases.map((c) => `${c.name}=${c.value}`).join(", ")} {"}"}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SchemaExplorer({ fromSpec, toSpec }: SchemaExplorerProps) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-white">
        Extracted <code className="text-violet-300">contractspecv0</code> Schemas
      </h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <SpecColumn title="Baseline Spec" spec={fromSpec} />
        <SpecColumn title="Candidate Spec" spec={toSpec} />
      </div>
    </section>
  );
}
