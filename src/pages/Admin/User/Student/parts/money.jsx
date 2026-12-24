/* Prices in EGP and USD, and the EGP / USD buttons of the Sell windows. */

const num = (v) => Number(v ?? 0) || 0;
const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
export const egpText = (v) => `${fmt(num(v))} EGP`;
export const usdText = (v) => `$${fmt(num(v))}`;
export const moneyText = (v, currency) => (currency === "USD" ? usdText(v) : egpText(v));

/** "2500 EGP" over "$50" (or "No USD price"). `price` = { egp, usd } or null. */
export function PriceTag({ egp, usd, className = "" }) {
  if (egp == null && usd == null) return <span className={`text-xs text-gray-300 whitespace-nowrap ${className}`}>No price</span>;
  return (
    <span className={`inline-flex flex-col leading-tight whitespace-nowrap ${className}`}>
      <span className="font-semibold text-gray-800">{egpText(egp)}</span>
      {num(usd) > 0 ? <span className="text-xs font-semibold text-blue-700">{usdText(usd)}</span> : <span className="text-[11px] text-gray-400">No USD price</span>}
    </span>
  );
}

/** Two buttons: Pay in EGP / Pay in USD. */
export function CurrencyButtons({ value, onChange, disabled }) {
  return (
    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Currency">
      {[["EGP", "Pay in EGP", "Egyptian pound"], ["USD", "Pay in USD", "US dollar"]].map(([c, label, sub]) => {
        const on = value === c;
        return (
          <button key={c} type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => onChange(c)}
            className={`rounded-xl border-2 px-3 py-2 text-left ${on ? "border-[#7d0a0a] bg-[#FDF2F2]" : "border-gray-200 bg-white hover:border-gray-300"}`}>
            <span className={`block text-sm font-extrabold ${on ? "text-one" : "text-gray-800"}`}>{label}</span>
            <span className="block text-[11px] text-gray-500">{sub}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Under a USD price: "≈ 2,695 EGP in the reports (1 USD = 53.9 EGP)". */
export function UsdHint({ amount, rate }) {
  const n = Number(amount);
  if (!rate) return <p className="text-[11px] mt-1 text-red-600">The USD → EGP rate is missing — set it in Settings → Currencies.</p>;
  if (!Number.isFinite(n)) return null;
  return <p className="text-[11px] mt-1 text-gray-500">≈ {Math.round(n * rate).toLocaleString("en-US")} EGP in the reports (1 USD = {rate} EGP)</p>;
}
