import { useState } from "react";
import type { NormalizedContractSpec } from "@soroban-upgrade-guard/core";

interface SchemaExplorerProps {
  fromSpec: NormalizedContractSpec;
  toSpec: NormalizedContractSpec;
}

type CategoryFilter =
  | "all"
  | "functions"
  | "structs"
  | "unions"
  | "enums"
  | "errors"
  | "events";

const FILTERS: Array<{ id: CategoryFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "functions", label: "Functions" },
  { id: "structs", label: "Structs" },
  { id: "unions", label: "Unions" },
  { id: "enums", label: "Enums" },
  { id: "errors", label: "Errors" },
  { id: "events", label: "Events" },
];

function qualifiedKey(item: { name: string; lib?: string }): string {
  return item.lib ? `${item.lib}::${item.name}` : item.name;
}

function SpecColumn({
  title,
  spec,
  otherSpec,
  filter,
  mode,
}: {
  title: string;
  spec: NormalizedContractSpec;
  otherSpec: NormalizedContractSpec;
  filter: CategoryFilter;
  mode: "baseline" | "candidate";
}) {
  const otherFnNames = new Set(otherSpec.functions.map((f) => f.name));
  const otherStructKeys = new Set(otherSpec.structs.map(qualifiedKey));
  const otherUnionKeys = new Set(otherSpec.unions.map(qualifiedKey));
  const otherEnumKeys = new Set(otherSpec.enums.map(qualifiedKey));
  const otherErrorKeys = new Set(otherSpec.errorEnums.map(qualifiedKey));
  const otherEventKeys = new Set((otherSpec.events ?? []).map(qualifiedKey));

  const badgeFor = (presentInOther: boolean) => {
    if (presentInOther) return null;
    if (mode === "baseline") {
      return (
        <span className="ml-2 rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-rose-300">
          removed
        </span>
      );
    }
    return (
      <span className="ml-2 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
        added
      </span>
    );
  };

  const show = (cat: Exclude<CategoryFilter, "all">) =>
    filter === "all" || filter === cat;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            {title}
          </div>
          <div className="mt-0.5 truncate font-mono text-xs text-violet-300">
            {spec.sourceLabel}
          </div>
        </div>
        {spec.envMeta && (
          <span className="shrink-0 rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-slate-300">
            p{spec.envMeta.interfaceVersion.protocol}.
            {spec.envMeta.interfaceVersion.preRelease}
          </span>
        )}
      </div>

      <div className="grid grid-cols-5 gap-2 text-center">
        {[
          ["Funcs", spec.functions.length],
          ["Structs", spec.structs.length],
          ["Unions", spec.unions.length],
          ["Enums", spec.enums.length],
          ["Errors", spec.errorEnums.length],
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

      <div className="max-h-72 space-y-2 overflow-y-auto pr-1 font-mono text-[11px]">
        {show("functions") &&
          spec.functions.map((fn) => (
            <div
              key={fn.name}
              className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-slate-300"
            >
              <span className="text-violet-300">fn</span> {fn.name}(
              {fn.inputs.map((i) => `${i.name}: ${i.type}`).join(", ")})
              {fn.outputs.length > 0 ? ` -> ${fn.outputs.join(", ")}` : ""}
              {badgeFor(otherFnNames.has(fn.name))}
            </div>
          ))}

        {show("structs") &&
          spec.structs.map((s) => {
            const key = qualifiedKey(s);
            return (
              <div
                key={key}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-slate-300"
              >
                <span className="text-cyan-300">struct</span> {key} {"{"}{" "}
                {s.fields.map((f) => `${f.name}: ${f.type}`).join(", ")} {"}"}
                {badgeFor(otherStructKeys.has(key))}
              </div>
            );
          })}

        {show("unions") &&
          spec.unions.map((u) => {
            const key = qualifiedKey(u);
            return (
              <div
                key={key}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-slate-300"
              >
                <span className="text-amber-300">union</span> {key} {"{"}{" "}
                {u.cases
                  .map((c) =>
                    c.kind === "void"
                      ? c.name
                      : `${c.name}(${c.types.join(", ")})`
                  )
                  .join(" | ")}{" "}
                {"}"}
                {badgeFor(otherUnionKeys.has(key))}
              </div>
            );
          })}

        {show("enums") &&
          spec.enums.map((e) => {
            const key = qualifiedKey(e);
            return (
              <div
                key={key}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-slate-300"
              >
                <span className="text-emerald-300">enum</span> {key} {"{"}{" "}
                {e.cases.map((c) => `${c.name}=${c.value}`).join(", ")} {"}"}
                {badgeFor(otherEnumKeys.has(key))}
              </div>
            );
          })}

        {show("errors") &&
          spec.errorEnums.map((err) => {
            const key = qualifiedKey(err);
            return (
              <div
                key={key}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-slate-300"
              >
                <span className="text-rose-300">error</span> {key} {"{"}{" "}
                {err.cases.map((c) => `${c.name}=${c.value}`).join(", ")} {"}"}
                {badgeFor(otherErrorKeys.has(key))}
              </div>
            );
          })}

        {show("events") &&
          (spec.events ?? []).map((ev) => {
            const key = qualifiedKey(ev);
            return (
              <div
                key={key}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-slate-300"
              >
                <span className="text-fuchsia-300">event</span> {key}(
                {ev.params.map((p) => `${p.name}: ${p.type}`).join(", ")})
                {badgeFor(otherEventKeys.has(key))}
              </div>
            );
          })}
      </div>
    </div>
  );
}

export function SchemaExplorer({ fromSpec, toSpec }: SchemaExplorerProps) {
  const [filter, setFilter] = useState<CategoryFilter>("all");

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-white">
          Extracted <code className="text-violet-300">contractspecv0</code>{" "}
          Schemas
        </h2>

        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                filter === f.id
                  ? "bg-violet-500 text-slate-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SpecColumn
          title="Baseline Spec"
          spec={fromSpec}
          otherSpec={toSpec}
          filter={filter}
          mode="baseline"
        />
        <SpecColumn
          title="Candidate Spec"
          spec={toSpec}
          otherSpec={fromSpec}
          filter={filter}
          mode="candidate"
        />
      </div>
    </section>
  );
}
