import { useEffect, useState } from "react";
import { COUNTRIES, DEFAULT_COUNTRY, countryByIso, joinPhone, splitPhone } from "@/lib/countries";

/**
 * Phone with a country code: pick the country (Egypt +20, Saudi Arabia +966, …) and type the number beside it.
 * The value is the full number to save, "+201012345678" ("" when empty). A leading 0 is fine — it's dropped.
 * Older saved numbers ("01012345678") open as Egypt with the number filled in, and stay as they are until edited.
 */
export default function PhoneField({ value, onChange, error, placeholder, id }) {
  const [iso, setIso] = useState(() => splitPhone(value).iso);
  const [text, setText] = useState(() => splitPhone(value).number);

  // the form loaded another value (edit page): show it
  useEffect(() => {
    const mine = joinPhone(iso, text);
    if ((value || "") === mine || (!value && !text)) return;
    if (value && splitPhone(value, iso).number === text.replace(/\D/g, "").replace(/^0+/, "")) return; // same number, older format
    const s = splitPhone(value, iso);
    setIso(s.iso);
    setText(s.number);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const c = countryByIso(iso);
  const emit = (nextIso, nextText) => onChange(joinPhone(nextIso, nextText));

  return (
    <div className={`flex rounded-xl border bg-white overflow-hidden focus-within:ring-2 focus-within:ring-one/10 ${error ? "border-red-400" : "border-gray-200 focus-within:border-one"}`}>
      <select
        aria-label="Country code"
        value={iso}
        onChange={(e) => { setIso(e.target.value); emit(e.target.value, text); }}
        className="shrink-0 w-[7.5rem] sm:w-[9.5rem] px-2 py-2.5 text-sm bg-gray-50 border-r border-gray-200 outline-none cursor-pointer"
        title={`${c.name} (+${c.dial})`}
      >
        {COUNTRIES.map((k) => (
          <option key={k.iso} value={k.iso}>{k.flag} +{k.dial} {k.name}</option>
        ))}
      </select>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        value={text}
        onChange={(e) => { const t = e.target.value.replace(/[^\d\s-]/g, ""); setText(t); emit(iso, t); }}
        placeholder={placeholder || (iso === DEFAULT_COUNTRY ? "10 1234 5678" : iso === "SA" ? "5X XXX XXXX" : "Phone number")}
        className="flex-1 min-w-0 px-3 py-2.5 text-sm outline-none bg-transparent"
      />
    </div>
  );
}
