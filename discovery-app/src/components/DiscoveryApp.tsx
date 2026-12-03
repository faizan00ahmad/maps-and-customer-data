"use client";

import dynamic from "next/dynamic";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import Questionnaire from "./Questionnaire";
import { compute, findExisting, type Dataset, type Prospect } from "@/lib/data";

const ClientMap = dynamic(() => import("./ClientMap"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center text-sm text-neutral-400">Loading map…</div>,
});

const EMPTY: Prospect = { firm: "", contact: "", phone: "", location: "", address: "", point: null, type: "", model: "", software: "" };
const fmt = (n: number) => n.toLocaleString("en-US");

export default function DiscoveryApp() {
  const [data, setData] = useState<Dataset | null>(null);
  const [error, setError] = useState(false);
  const [p, setP] = useState<Prospect>(EMPTY);
  const [loc, setLoc] = useState(""); // location as typed; debounced into p.location
  const [focusId, setFocusId] = useState<number | null>(null);
  const [onResults, setOnResults] = useState(false);

  useEffect(() => {
    fetch("/data/clients.json")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setError(true));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setP((s) => (s.location === loc ? s : { ...s, location: loc })), 350);
    return () => clearTimeout(t);
  }, [loc]);

  const prospect = useDeferredValue(p);
  const { location, point, type, model, software } = prospect;
  // the firm name is left out on purpose: typing it must not re-filter the map or move the camera
  const res = useMemo(
    () => (data ? compute({ firm: "", contact: "", phone: "", location, address: "", point, type, model, software }, data) : null),
    [location, point, type, model, software, data],
  );
  const existing = useMemo(() => (data ? findExisting(p.firm, data.clients) : null), [p.firm, data]);
  const nearbyIds = useMemo(() => new Set(res?.nearby.map((c) => c.id) ?? []), [res]);
  // on the Results step the nearest three get numbered pins that match the list on the left
  const rankIds = useMemo(() => (onResults ? res?.closest.slice(0, 3).map((c) => c.id) ?? [] : []), [res, onResults]);

  const set = (patch: Partial<Prospect>) => { setFocusId(null); setP((s) => ({ ...s, ...patch })); };
  const reset = () => { setP(EMPTY); setLoc(""); setFocusId(null); };

  if (error) {
    return (
      <main className="grid h-[100dvh] place-items-center p-6 text-center">
        <div>
          <p className="text-lg font-semibold">The client list could not be loaded.</p>
          <p className="mt-1 text-neutral-500">Run <code className="rounded bg-black/5 px-1.5">npm run data</code> to build public/data/clients.json, then reload.</p>
        </div>
      </main>
    );
  }

  const matchCount = res?.matches.length ?? 0;
  const where = res?.place?.label ?? "";

  return (
    <main className="relative flex min-h-[100dvh] flex-col lg:block lg:h-[100dvh] lg:overflow-hidden">
      {/* map */}
      <section className="relative order-2 h-[62dvh] lg:fixed lg:inset-0 lg:h-auto">
        {data && res && (
          <ClientMap
            all={data.clients}
            matches={res.matches}
            active={res.active}
            place={res.place}
            firm={p.firm}
            focusId={focusId}
            nearbyIds={nearbyIds}
            rankIds={rankIds}
          />
        )}
      </section>

      {/* questionnaire and results */}
      <Questionnaire
        data={data}
        p={p}
        set={set}
        loc={loc}
        setLoc={(v) => { setFocusId(null); setLoc(v); }}
        existing={existing}
        res={res}
        reset={reset}
        onFocus={setFocusId}
        onResults={setOnResults}
      />

      {/* live preview while the customer answers; the full picture is on the Results step */}
      {!onResults && res && (
        <section aria-live="polite" className="order-3 z-10 m-3 lg:absolute lg:right-5 lg:top-5 lg:m-0 lg:w-[300px]">
          <div className="glass rounded-[24px] p-5">
            <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-neutral-400">On the map</p>
            <p className="mt-2 text-[40px] font-semibold leading-none tracking-tight tabular-nums">{fmt(res.active ? matchCount : data!.meta.count)}</p>
            <p className="mt-1.5 text-[14px] leading-snug text-neutral-600">
              {res.active && p.type ? `${p.type.toLowerCase()} businesses run Edusoft` : "businesses run Edusoft"}
            </p>
            {res.place && res.active && (
              <>
                <div className="my-4 h-px bg-black/[0.06]" />
                <p className="text-[30px] font-semibold leading-none tracking-tight tabular-nums">{fmt(res.nearby.length)}</p>
                <p className="mt-1.5 text-[14px] leading-snug text-neutral-600">
                  {res.place.kind === "point" ? "of them within 3 km of you" : res.place.kind === "area" ? `of them in the ${where.replace(", Multan", "")} area` : `of them in and around ${where}`}
                </p>
              </>
            )}
            <p className="mt-4 text-[12.5px] leading-snug text-neutral-400">
              {res.active ? "Tap any pin to see the business and the Edusoft software it runs." : "Answer a few questions to see businesses like yours."}
            </p>
          </div>
        </section>
      )}
    </main>
  );
}
