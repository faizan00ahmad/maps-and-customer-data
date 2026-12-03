"use client";

import { useId, useMemo, useRef, useState } from "react";

type Props = {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; hint?: string; dot?: string }[];
  placeholder?: string;
  allowFree?: boolean; // keep typed text even if it is not an option (locations)
};

export default function Combobox({ label, value, onChange, options, placeholder, allowFree }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null); // null = show value
  const [hi, setHi] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const shown = text ?? value;

  const filtered = useMemo(() => {
    const q = (text ?? "").toLowerCase().trim();
    const list = q ? options.filter((o) => o.value.toLowerCase().includes(q)) : options;
    return list.slice(0, 40);
  }, [text, options]);

  const pick = (v: string) => {
    onChange(v);
    setText(null);
    setOpen(false);
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="field-label">{label}</label>
      <div className="relative">
        <input
          id={id}
          ref={input}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          autoComplete="off"
          className="field pr-9"
          placeholder={placeholder}
          value={shown}
          onFocus={() => { setOpen(true); setHi(0); }}
          onBlur={() => setTimeout(() => {
            setOpen(false);
            if (text !== null) {
              if (allowFree) onChange(text.trim());
              else {
                const exact = options.find((o) => o.value.toLowerCase() === text.trim().toLowerCase());
                if (exact) onChange(exact.value);
                else if (!text.trim()) onChange("");
              }
              setText(null);
            }
          }, 120)}
          onChange={(e) => { setText(e.target.value); setOpen(true); setHi(0); if (allowFree) onChange(e.target.value); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, filtered.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
            else if (e.key === "Enter") { e.preventDefault(); if (open && filtered[hi]) pick(filtered[hi].value); else if (allowFree) pick((text ?? value).trim()); }
            else if (e.key === "Escape") { setOpen(false); setText(null); }
          }}
        />
        {value && (
          <button
            type="button"
            aria-label={`Clear ${label}`}
            className="absolute right-2 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full text-[13px] text-neutral-500 hover:bg-black/5"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => { pick(""); input.current?.focus(); }}
          >
            ✕
          </button>
        )}
      </div>
      {open && filtered.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="absolute z-30 mt-1.5 max-h-64 w-full overflow-auto rounded-2xl border border-black/5 bg-white/90 p-1 shadow-xl backdrop-blur-xl">
          {filtered.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-[14px] ${i === hi ? "bg-black/[0.05]" : ""}`}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setHi(i)}
              onClick={() => pick(o.value)}
            >
              <span className="flex items-center gap-2 truncate">
                {o.dot && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: o.dot }} />}
                <span className="truncate">{o.value}</span>
              </span>
              {o.hint && <span className="shrink-0 text-[12px] tabular-nums text-neutral-400">{o.hint}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
