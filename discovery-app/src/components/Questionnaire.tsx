"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Combobox from "./Combobox";
import { TypeIcon } from "./Icons";
import { MODELS, checkPhone, suggestedSoftware, type Client, type Dataset, type Prospect, type Result } from "@/lib/data";
import { typeColor } from "@/lib/colors";
import { BRAND, product, shortProduct } from "@/lib/brand";
import { outcomesFor, TESTIMONIALS } from "@/lib/outcomes";
import BrandMark from "./BrandMark";

type Props = {
  data: Dataset | null;
  p: Prospect;
  set: (patch: Partial<Prospect>) => void;
  loc: string;
  setLoc: (v: string) => void;
  existing: Client | null;
  res: Result | null;
  reset: () => void;
  onFocus: (id: number) => void;
  onResults: (on: boolean) => void;
};

// The order a sales visit actually goes: who are you, what do you do, where, how big, then the proof.
const STEPS = ["About you", "Business", "Location", "Setup", "Results"] as const;
const LAST = STEPS.length - 1;
const MODEL_INFO: Record<string, string> = {
  "Single Outlet": "One shop or outlet",
  Chain: "Two or more branches",
  Wholesale: "I supply shops and dealers",
  Hybrid: "Shop counter plus wholesale",
};
const TOP_CITIES = ["Multan", "Dera Ghazi Khan", "Khanewal", "Kot Addu", "Layyah", "Lahore"];
const fmt = (n: number) => n.toLocaleString("en-US");

type Sent = "idle" | "sending" | "sent" | "error";

export default function Questionnaire({ data, p, set, loc, setLoc, existing, res, reset, onFocus, onResults }: Props) {
  const [step, setStep] = useState(0);
  const [sent, setSent] = useState<Sent>("idle");
  const [gps, setGps] = useState<"idle" | "finding" | "ok" | "denied" | "error">("idle");
  const findMe = () => {
    if (!("geolocation" in navigator)) return setGps("error");
    setGps("finding");
    navigator.geolocation.getCurrentPosition(
      (pos) => { set({ point: [+pos.coords.latitude.toFixed(6), +pos.coords.longitude.toFixed(6)] }); setGps("ok"); },
      (err) => setGps(err.code === err.PERMISSION_DENIED ? "denied" : "error"),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };
  const body = useRef<HTMLDivElement>(null);
  const firmInput = useRef<HTMLInputElement>(null);

  const go = (n: number) => setStep(Math.max(0, Math.min(LAST, n)));
  const next = () => go(step + 1);
  const pickThenNext = (patch: Partial<Prospect>) => {
    set(patch);
    setTimeout(next, 220); // let the selection register before moving on
  };

  useEffect(() => onResults(step === LAST), [step, onResults]);

  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
    if (step === 0) firmInput.current?.focus();
  }, [step]);

  const phone = checkPhone(p.phone);
  const phoneBad = p.phone.trim().length >= 4 && !phone.valid;

  // "how many do we already serve?" counts, by type and (within the chosen type) by setup
  const counts = useMemo(() => {
    const types = new Map<string, number>();
    const models = new Map<string, number>();
    const sw = new Map<string, number>();
    const cities = new Map<string, number>(); // same type, per city
    const allCities = new Map<string, number>(); // every type, per city
    const areas = new Map<string, number>();
    data?.clients.forEach((c) => {
      types.set(c.type, (types.get(c.type) ?? 0) + 1);
      if (c.city) allCities.set(c.city, (allCities.get(c.city) ?? 0) + 1);
      if (!p.type || c.type === p.type) {
        models.set(c.model, (models.get(c.model) ?? 0) + 1);
        c.deployed.forEach((s) => sw.set(s, (sw.get(s) ?? 0) + 1));
        if (c.city) cities.set(c.city, (cities.get(c.city) ?? 0) + 1);
        if (c.area) areas.set(c.area, (areas.get(c.area) ?? 0) + 1);
      }
    });
    return { types, models, sw, cities, allCities, areas };
  }, [data, p.type]);

  const placeOptions = useMemo(
    () =>
      data
        ? [
            ...data.meta.cities.map((c) => ({ value: c, hint: fmt(counts.cities.get(c) ?? 0) })),
            ...data.meta.areas.map((a) => ({ value: `${a}, Multan`, hint: fmt(counts.areas.get(a) ?? 0) })),
          ]
        : [],
    [data, counts],
  );

  const suggested = data ? suggestedSoftware(p.type, data.meta) : [];
  const pick = p.software || suggested[0] || "";
  const answered = [!!p.firm.trim(), !!p.type, !!loc || !!p.point, !!p.model, false];
  const cityName = res?.cityName || "";
  const cityAll = cityName ? counts.allCities.get(cityName) ?? 0 : 0;
  const cityType = cityName && p.type ? counts.cities.get(cityName) ?? 0 : cityAll;
  const inMultan = /multan/i.test(loc) || res?.place?.kind === "area";
  const typeWord = p.type ? p.type.replace(/ & .*/, "").toLowerCase() : "";

  const canSend = !!p.firm.trim() && phone.valid;
  const sendDetails = async () => {
    if (!canSend || !res) return;
    setSent("sending");
    const lead = {
      firm: p.firm.trim(),
      contact: p.contact.trim(),
      phone: phone.pretty,
      type: p.type,
      location: res.place?.kind === "point" ? loc || res.cityName : res.place?.label || loc,
      city: cityName,
      address: p.address.trim(),
      gps: p.point ? `${p.point[0]}, ${p.point[1]}` : "",
      model: p.model,
      software: pick ? product(pick) : "",
      sameType: p.type ? counts.types.get(p.type) ?? 0 : 0,
      cityAll,
      cityType,
      nearby: res.nearby.length,
      existingClient: existing ? `${existing.name} (#${existing.id})` : "",
    };
    try {
      const r = await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lead) });
      if (!r.ok) throw new Error(String(r.status));
      setSent("sent");
    } catch {
      setSent("error");
    }
  };

  const startOver = () => { reset(); setStep(0); setSent("idle"); };

  return (
    <aside className="glass order-1 z-10 m-3 flex flex-col overflow-hidden rounded-[28px] lg:absolute lg:bottom-5 lg:left-5 lg:top-5 lg:m-0 lg:w-[410px]">
      {/* brand + progress */}
      <div className="px-6 pt-5">
        <div className="mb-5 flex items-center justify-between gap-3">
          <BrandMark height={30} />
          <p className="text-right text-[11.5px] leading-tight text-neutral-500">
            {data ? <><b className="font-semibold tabular-nums text-neutral-800">{fmt(data.meta.count)}</b> businesses<br />run {BRAND.company}</> : BRAND.tagline}
          </p>
        </div>
        <div className="flex items-center justify-between">
          <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-neutral-400">{STEPS[step]}</p>
          <p className="text-[12px] tabular-nums text-neutral-400">{step === LAST ? "Your results" : `${step + 1} of ${LAST}`}</p>
        </div>
        <nav aria-label="Questionnaire steps" className="mt-3 flex gap-1.5">
          {STEPS.map((s, i) => (
            <button
              key={s}
              type="button"
              onClick={() => go(i)}
              aria-current={step === i ? "step" : undefined}
              aria-label={`${s}${answered[i] ? " (answered)" : ""}`}
              className={`h-1.5 flex-1 rounded-full transition-colors ${step === i ? "bg-accent" : answered[i] ? "bg-accent/40" : "bg-black/10"} hover:bg-accent/70`}
            />
          ))}
        </nav>
      </div>

      <div ref={body} className="scroll-thin min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-6">
        {step === 0 && (
          <Q title="Let’s get to know your business" hint="A few quick questions, then we’ll show you businesses like yours that already run Edusoft.">
            <label className="lbl" htmlFor="firm">What’s your business called?</label>
            <input
              ref={firmInput}
              id="firm"
              className="field !py-3.5 !text-[17px]"
              placeholder="e.g. Al-Madina Super Mart"
              value={p.firm}
              autoComplete="off"
              onChange={(e) => set({ firm: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && document.getElementById("contact")?.focus()}
            />
            {existing && (
              <div className="mt-3 rounded-2xl bg-amber-500/10 p-3.5 text-[13.5px] text-amber-900">
                <p className="font-semibold">Welcome back! You’re already with Edusoft</p>
                <p className="mt-0.5">
                  {existing.name}
                  {existing.city ? ` · ${existing.city}` : ""}
                  {existing.deployed.length ? ` · runs ${existing.deployed.map(product).join(", ")}` : ""}
                </p>
              </div>
            )}
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <div>
                <label className="lbl" htmlFor="contact">Your name</label>
                <input id="contact" className="field" placeholder="e.g. Ahmed Raza" value={p.contact} autoComplete="off"
                  onChange={(e) => set({ contact: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && document.getElementById("phone")?.focus()} />
              </div>
              <div>
                <label className="lbl" htmlFor="phone">Your phone number</label>
                <input id="phone" className="field tabular-nums" inputMode="tel" placeholder="0300-1234567" value={p.phone} autoComplete="off"
                  aria-invalid={phoneBad} aria-describedby="phone-help"
                  onChange={(e) => set({ phone: e.target.value })}
                  onBlur={() => phone.valid && set({ phone: phone.pretty })}
                  onKeyDown={(e) => e.key === "Enter" && next()} />
                <p id="phone-help" className={`mt-1.5 text-[12.5px] ${phoneBad ? "text-red-600" : "text-neutral-400"}`}>
                  {phoneBad ? "Please enter a Pakistani number, like 0300-1234567 or 061-4512345" : "So our team can call you back. We never share it."}
                </p>
              </div>
            </div>
          </Q>
        )}

        {step === 1 && (
          <Q title="What does your business do?" hint="Pick the closest one. The number shows how many already run Edusoft.">
            <div className="grid grid-cols-2 gap-2.5">
              {(data?.meta.types ?? []).map((t) => (
                <Card key={t} selected={p.type === t} onClick={() => pickThenNext({ type: p.type === t ? "" : t, software: "" })}>
                  <span className="grid h-9 w-9 place-items-center rounded-xl text-white" style={{ background: typeColor(t) }}>
                    <TypeIcon name={t} />
                  </span>
                  <span className="mt-2.5 block text-[14px] font-semibold leading-tight">{t}</span>
                  <span className="mt-0.5 block text-[12.5px] tabular-nums text-neutral-500">{fmt(counts.types.get(t) ?? 0)} use Edusoft</span>
                </Card>
              ))}
            </div>
          </Q>
        )}

        {step === 2 && (
          <Q
            title="Where is your business?"
            hint="Your city, shop address and, if you can, your exact location, so we can show Edusoft businesses right around you."
          >
            <Combobox label="Your city or area" value={loc} onChange={setLoc} options={placeOptions} placeholder="Type your city or area" allowFree />
            {loc && res && !res.place && p.location === loc && (
              <p className="mt-2 text-[13px] text-neutral-500">We don’t have businesses listed in “{loc}” yet. Try your nearest city.</p>
            )}
            <label className="lbl mt-4" htmlFor="address">Shop address</label>
            <input id="address" className="field" placeholder="e.g. Shop 12, Hussain Agahi Bazaar" value={p.address} autoComplete="street-address"
              onChange={(e) => set({ address: e.target.value })} />
            <button type="button" onClick={p.point ? () => { set({ point: null }); setGps("idle"); } : findMe} disabled={gps === "finding"}
              className={`mt-3 flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition ${p.point ? "border-accent bg-accent/[0.06]" : "border-black/[0.07] bg-white/75 hover:bg-white"}`}>
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${p.point ? "bg-accent text-white" : "bg-accent/10 text-accent"}`}>
                <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1113 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.4" /></svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold">
                  {gps === "finding" ? "Finding your location…" : p.point ? "Exact location added" : "Use my current location"}
                </span>
                <span className={`block text-[12.5px] ${gps === "denied" || gps === "error" ? "text-red-600" : "text-neutral-500"}`}>
                  {gps === "denied" ? "Location permission was blocked. Type your address instead."
                    : gps === "error" ? "Couldn’t get your location. Type your address instead."
                    : p.point ? `Pinned on the map${res?.cityName ? ` · ${res.cityName}` : ""} · tap to remove`
                    : "Best if you are at your shop right now"}
                </span>
              </span>
            </button>
            <p className="mb-2 mt-5 text-[12px] font-medium text-neutral-500">Popular cities</p>
            <div className="flex flex-wrap gap-2">
              {TOP_CITIES.map((c) => (
                <button key={c} type="button" className="chip" aria-pressed={loc === c} onClick={() => setLoc(c)}>
                  {c} <span className="tabular-nums text-neutral-400">{fmt(counts.cities.get(c) ?? 0)}</span>
                </button>
              ))}
            </div>
            {inMultan && (
              <>
                <p className="mb-2 mt-5 text-[12px] font-medium text-neutral-500">Pick your area in Multan</p>
                <div className="flex flex-wrap gap-2">
                  {(data?.meta.areas ?? []).slice(0, 12).map((a) => (
                    <button key={a} type="button" className="chip" aria-pressed={loc === `${a}, Multan`} onClick={() => setLoc(`${a}, Multan`)}>
                      {a}
                    </button>
                  ))}
                </div>
              </>
            )}
          </Q>
        )}

        {step === 3 && (
          <Q title="How do you run your business?" hint={p.type ? `Numbers show ${typeWord} businesses like yours on Edusoft.` : "Numbers show businesses like yours on Edusoft."}>
            <div className="flex flex-col gap-2.5">
              {MODELS.map((m) => (
                <Card key={m} row selected={p.model === m} onClick={() => pickThenNext({ model: p.model === m ? "" : m })}>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                    <TypeIcon name={m} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{m}</span>
                    <span className="block text-[13px] text-neutral-500">{MODEL_INFO[m]}</span>
                  </span>
                  <span className="text-[13px] tabular-nums text-neutral-400">{fmt(counts.models.get(m) ?? 0)}</span>
                </Card>
              ))}
            </div>
          </Q>
        )}

        {step === LAST && sent === "sent" && (
          <section className="pt-6 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={BRAND.mark} alt="" className="mx-auto h-16 w-16 rounded-full shadow-[0_0_0_3px_var(--accent)]" />
            <h2 className="mt-5 text-[26px] font-semibold leading-tight tracking-tight">Thank you{p.contact.trim() ? `, ${p.contact.trim().split(" ")[0]}` : ""}!</h2>
            <p className="mx-auto mt-2 max-w-[290px] text-[15px] leading-snug text-neutral-500">
              Our team will call you on <b className="font-semibold text-neutral-800">{phone.pretty}</b> soon to show you {pick ? product(pick) : "Edusoft"}.
            </p>
          </section>
        )}

        {step === LAST && sent !== "sent" && data && res && (
          <Proof
            p={p}
            phone={phone.pretty}
            res={res}
            total={data.meta.count}
            typeCount={p.type ? counts.types.get(p.type) ?? 0 : data.meta.count}
            cityName={cityName}
            cityAll={cityAll}
            cityType={cityType}
            cityWise={Array.from((p.type ? counts.cities : counts.allCities).entries()).sort((a, b) => b[1] - a[1])}
            typeWord={typeWord}
            suggested={suggested}
            others={Array.from(counts.sw.entries()).sort((a, b) => b[1] - a[1]).map(([s]) => s).filter((s) => !suggested.includes(s)).slice(0, 6)}
            swCount={(s) => counts.sw.get(s) ?? 0}
            pick={pick}
            setSoftware={(s) => set({ software: s === p.software ? "" : s })}
            onFocus={onFocus}
            editStep={go}
          />
        )}
      </div>

      {/* footer actions */}
      <div className="flex items-center gap-2 border-t border-black/[0.06] px-6 py-4">
        {step > 0 && sent !== "sent" && (
          <button type="button" onClick={() => go(step - 1)} className="rounded-full px-4 py-2.5 text-[15px] font-medium text-neutral-600 hover:bg-black/5">
            Back
          </button>
        )}
        <span className="flex-1" />
        {step < LAST ? (
          <>
            {!answered[step] && step > 0 && (
              <button type="button" onClick={next} className="rounded-full px-3 py-2.5 text-[14px] text-neutral-500 hover:bg-black/5">
                Skip
              </button>
            )}
            <button type="button" onClick={next} className="rounded-full bg-accent px-6 py-2.5 text-[15px] font-semibold text-white transition hover:brightness-110">
              {step === LAST - 1 ? "See my results" : "Continue"}
            </button>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-end gap-1.5">
            {sent === "sent" ? (
              <button type="button" onClick={startOver} className="rounded-full bg-neutral-900 px-6 py-2.5 text-[15px] font-semibold text-white hover:bg-neutral-700">
                Start again
              </button>
            ) : (
              <>
                <button type="button" onClick={sendDetails} disabled={!canSend || sent === "sending"} className="whitespace-nowrap rounded-full bg-accent px-6 py-2.5 text-[15px] font-semibold text-white hover:brightness-110 disabled:opacity-40">
                  {sent === "sending" ? "Sending…" : "Book a demo"}
                </button>
                <p className={`text-right text-[11.5px] leading-tight ${sent === "error" ? "text-red-600" : "text-neutral-400"}`}>
                  {sent === "error" ? "Couldn’t send. Please try again." : canSend ? "Our team will call you to fix a time." : "Add your business name and phone first."}
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

type ProofProps = {
  p: Prospect;
  phone: string;
  res: Result;
  total: number;
  typeCount: number;
  cityName: string;
  cityAll: number;
  cityType: number;
  cityWise: [string, number][];
  typeWord: string;
  suggested: string[];
  others: string[];
  swCount: (s: string) => number;
  pick: string;
  setSoftware: (s: string) => void;
  onFocus: (id: number) => void;
  editStep: (n: number) => void;
};

const NOUN: Record<string, string> = {
  Pharmacy: "pharmacies",
  "Retail & Mart": "shops and marts",
  "Restaurant & Food": "restaurants and food businesses",
  "Distribution & Trading": "distributors and traders",
  "Hospital & Lab": "hospitals and labs",
  "Fuel Station": "fuel stations",
  "Real Estate": "real estate businesses",
  Agriculture: "agri businesses",
  Manufacturing: "manufacturers",
  Education: "schools and bookshops",
  Services: "service businesses",
};

/** Results: one clear verdict, the numbers behind it, what they get, who to visit, and a next step. */
function Proof({ p, res, total, typeCount, cityName, cityAll, cityType, cityWise, suggested, others, swCount, pick, setSoftware, onFocus, editStep }: ProofProps) {
  const noun = (p.type && NOUN[p.type]) || "businesses";
  const near = res.place && res.place.kind !== "city" ? res.nearby.length : 0;
  const headline =
    cityName && p.type && cityType > 0
      ? `${fmt(cityType)} ${noun} in ${cityName} already run Edusoft`
      : p.type
        ? `${fmt(typeCount)} ${noun} across Pakistan run Edusoft`
        : `${fmt(total)} businesses across Pakistan run Edusoft`;
  const quote = TESTIMONIALS[p.type];
  const closest = res.closest.slice(0, 3);
  return (
    <section>
      <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-accent">Results for {p.firm.trim() || "your business"}</p>
      <h2 className="mt-1.5 text-[25px] font-semibold leading-[1.15] tracking-tight text-balance">{headline}.</h2>
      <p className="mt-2 text-[14.5px] leading-snug text-neutral-600">
        {near > 0
          ? `${fmt(near)} of them are within ${res.place!.radiusKm} km of ${res.place!.kind === "point" ? "your shop" : "you"}. You’d be joining your neighbours, not trying something new.`
          : cityName
            ? `You’d be in good company: Edusoft has served ${noun === "businesses" ? "businesses" : noun} like yours since 2000.`
            : "Add your city to see who uses Edusoft near you."}
      </p>

      {/* the numbers behind the headline, from everyone down to businesses exactly like theirs */}
      <ol className="mt-4 overflow-hidden rounded-2xl bg-white/75">
        <Rung n={total} text="businesses across Pakistan" />
        <Rung n={p.type ? typeCount : null} text={p.type ? `${noun}, all cities` : "Add your business type"} onClick={() => editStep(1)} />
        <Rung n={cityName ? cityAll : null} text={cityName ? `businesses of every kind in ${cityName}` : "Add your city"} onClick={() => editStep(2)} />
        <Rung n={cityName && p.type ? cityType : null} text={cityName && p.type ? `${noun} in ${cityName}` : "Add your city and type"} strong onClick={() => editStep(cityName ? 1 : 2)} />
      </ol>
      <p className="mt-1.5 px-1 text-[11.5px] text-neutral-400">Counts are Edusoft clients on record. Every one is a pin on the map.</p>

      {/* what they get */}
      {pick && (
        <div className="mt-5 rounded-2xl bg-neutral-900 p-4 text-white">
          <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-white/50">{p.software ? "Your choice" : "Recommended for you"}</p>
          <p className="mt-1 text-[21px] font-semibold leading-tight tracking-tight">{product(pick)}</p>
          <p className="mt-0.5 text-[13px] text-white/60">Running at {fmt(swCount(pick))} {noun} today</p>
          <ul className="mt-3 flex flex-col gap-2">
            {outcomesFor(pick).map((o) => (
              <li key={o} className="flex gap-2.5 text-[14px] leading-snug text-white/90">
                <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0 text-[#F6B54C]" fill="none" stroke="currentColor" strokeWidth={3} aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                {o}
              </li>
            ))}
          </ul>
          {(suggested.length > 1 || others.length > 0) && (
            <div className="mt-4 border-t border-white/10 pt-3">
              <p className="mb-2 text-[12px] text-white/50">Also used by {noun}</p>
              <div className="flex flex-wrap gap-1.5">
                {[...suggested, ...others].filter((s) => s !== pick).slice(0, 4).map((s) => (
                  <button key={s} type="button" onClick={() => setSoftware(s)} className="rounded-full bg-white/10 px-2.5 py-1 text-[12.5px] text-white/85 hover:bg-white/20">
                    {shortProduct(s)} <span className="tabular-nums text-white/50">{fmt(swCount(s))}</span>
                  </button>
                ))}
                {p.software && (
                  <button type="button" onClick={() => setSoftware(p.software)} className="rounded-full px-2.5 py-1 text-[12.5px] text-white/60 hover:underline">
                    Back to our pick
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* who they can visit: numbers match the pins on the map */}
      {closest.length > 0 && (
        <div className="mt-4 overflow-hidden rounded-2xl bg-white/75">
          <p className="px-4 pb-1 pt-3 text-[12px] font-medium uppercase tracking-[0.1em] text-neutral-400">See it running near you</p>
          <ul>
            {closest.map((c, i) => (
              <li key={c.id}>
                <button type="button" onClick={() => onFocus(c.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-black/[0.03]">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-neutral-900 text-[12px] font-bold text-white">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{c.name}</span>
                    <span className="block truncate text-[12px] text-neutral-500">
                      {[c.deployed[0] && shortProduct(c.deployed[0]), c.area || c.city].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="shrink-0 text-[12.5px] tabular-nums text-neutral-500">{c.km < 1 ? "<1" : c.km.toFixed(c.km < 10 ? 1 : 0)} km</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="px-4 pb-3 text-[11.5px] text-neutral-400">Tap a name to see it on the map. Numbers match the pins.</p>
        </div>
      )}

      {quote && (
        <figure className="mt-4 rounded-2xl border border-black/[0.06] bg-white/60 p-4">
          <blockquote className="text-[15px] font-medium leading-snug text-neutral-800">“{quote.quote}”</blockquote>
          <figcaption className="mt-1.5 text-[12.5px] text-neutral-500">{quote.who}, {quote.firm} · Edusoft client</figcaption>
        </figure>
      )}

      {cityWise.length > 1 && (
        <details className="group mt-4">
          <summary className="cursor-pointer list-none px-1 text-[13.5px] font-medium text-accent">
            <span className="group-open:hidden">See {noun} on Edusoft, city by city</span>
            <span className="hidden group-open:inline">Hide city by city</span>
          </summary>
          <CityWise rows={cityWise} mine={cityName} label={noun} />
        </details>
      )}
    </section>
  );
}

function Rung({ n, text, strong, onClick }: { n: number | null; text: string; strong?: boolean; onClick?: () => void }) {
  return (
    <li className={strong ? "bg-accent text-white" : "border-b border-black/[0.05]"}>
      <button type="button" onClick={onClick} disabled={!onClick || n != null} className="flex w-full items-baseline gap-3 px-4 py-3 text-left">
        <span className={`w-[64px] shrink-0 text-right font-semibold tabular-nums tracking-tight ${strong ? "text-[30px]" : "text-[24px]"} ${n == null ? "opacity-30" : ""}`}>
          {n == null ? "—" : fmt(n)}
        </span>
        <span className={`text-[14px] leading-snug ${strong ? "font-medium text-white" : n == null ? "text-accent" : "text-neutral-600"}`}>{text}</span>
      </button>
    </li>
  );
}

/** City by city: where businesses of this kind run Edusoft. The customer's city is always shown and highlighted. */
function CityWise({ rows, mine, label }: { rows: [string, number][]; mine: string; label: string }) {
  const top = rows.slice(0, 6);
  const own = rows.find(([c]) => c === mine);
  if (own && !top.some(([c]) => c === mine)) top.push(own);
  const max = Math.max(...top.map(([, n]) => n), 1);
  return (
    <div className="mt-4 rounded-2xl bg-white/75 p-4">
      <p className="mb-3 text-[12px] font-medium uppercase tracking-[0.1em] text-neutral-400">City by city · {label}</p>
      <ul className="flex flex-col gap-2">
        {top.map(([c, n]) => (
          <li key={c} className="grid grid-cols-[104px_1fr_40px] items-center gap-2.5 text-[13px]">
            <span className={`truncate ${c === mine ? "font-semibold text-neutral-900" : "text-neutral-600"}`}>{c === mine ? `${c} (you)` : c}</span>
            <span className="h-2 rounded-full bg-black/[0.06]">
              <span className={`block h-full rounded-full ${c === mine ? "bg-accent" : "bg-neutral-300"}`} style={{ width: `${Math.max(4, (n / max) * 100)}%` }} />
            </span>
            <span className="text-right tabular-nums text-neutral-500">{fmt(n)}</span>
          </li>
        ))}
      </ul>
      {rows.length > top.length && <p className="mt-2.5 text-[12px] text-neutral-400">and {fmt(rows.length - top.length)} more cities</p>}
    </div>
  );
}

function Q({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-[26px] font-semibold leading-tight tracking-tight text-balance">{title}</h2>
      <p className="mb-5 mt-1.5 text-[14.5px] leading-snug text-neutral-500">{hint}</p>
      {children}
    </section>
  );
}

function Card({ children, selected, onClick, row }: { children: React.ReactNode; selected: boolean; onClick: () => void; row?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`rounded-2xl border bg-white/75 p-3.5 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/20 ${
        row ? "flex items-center gap-3.5" : ""
      } ${selected ? "border-accent shadow-[0_0_0_1px_var(--accent)]" : "border-black/[0.07] hover:border-black/20 hover:bg-white"}`}
    >
      {children}
    </button>
  );
}
