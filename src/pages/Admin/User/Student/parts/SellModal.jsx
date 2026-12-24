import { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import axios from "@/api/api";
import { Modal, errText } from "@/components/admin/kit";
import { CurrencyButtons, UsdHint, egpText, usdText, moneyText } from "./money";

/* Sell a course / chapter / lesson to a student at ANY price the admin types (0 allowed).
   It records a completed payment for that price ("Sold by admin …", in Payments / Finance / Reports) and opens it
   for the plan's duration (+ extra days).
     GET  /api/admin/student/:id/sell-options?type&itemId → { item, plans, paymentMethods, owned }
     POST /api/admin/student/:id/sell { type, itemId, priceId, extraDays, amount, paymentMethodId, note } */
export default function SellModal({ studentId, studentName, row, onClose, onSold }) {
  const [opts, setOpts] = useState(null);
  const [err, setErr] = useState("");
  const [planId, setPlanId] = useState("");
  const [amount, setAmount] = useState("");
  const [extraDays, setExtraDays] = useState("");
  const [methodId, setMethodId] = useState("");
  const [note, setNote] = useState("");
  const [currency, setCurrency] = useState("EGP"); // the student pays in EGP or USD
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    axios.get(`/api/admin/student/${studentId}/sell-options`, { params: { type: row.type, itemId: row.id } })
      .then((r) => {
        if (!alive) return;
        const d = r?.data?.data || {};
        setOpts(d);
        const first = (d.plans || [])[0];
        if (first) { setPlanId(first.id); setAmount(String(first.price)); }
        if ((d.paymentMethods || []).length === 1) setMethodId(d.paymentMethods[0].id);
      })
      .catch((e) => alive && setErr(errText(e, "Could not load the prices")));
    return () => { alive = false; };
  }, [studentId, row.id, row.type]);

  const plan = useMemo(() => (opts?.plans || []).find((p) => p.id === planId) || null, [opts, planId]);
  const n = amount === "" ? NaN : Number(amount);
  const days = (plan ? Number(plan.days) || 0 : 0) + (Number(extraDays) || 0);
  const normalOf = (p, cur) => (p ? Number((cur === "USD" ? p.priceUsd : p.price) ?? 0) : 0);
  const normal = normalOf(plan, currency);
  const diff = plan && normal > 0 && Number.isFinite(n) ? n - normal : 0;
  const rate = opts?.egpPerUsd || null;

  const pickPlan = (id) => {
    setPlanId(id);
    const p = (opts?.plans || []).find((x) => x.id === id);
    if (p) setAmount(currency === "USD" && !normalOf(p, "USD") ? "" : String(normalOf(p, currency))); // the normal price as a start — change it freely
  };

  const pickCurrency = (cur) => {
    setCurrency(cur);
    const v = normalOf(plan, cur);
    setAmount(plan ? (cur === "USD" && !v ? "" : String(v)) : "");
  };

  const sell = async () => {
    if (!Number.isFinite(n) || n < 0) { toast.error("Write the price (0 or more)"); return; }
    if (!methodId) { toast.error("Choose the payment method"); return; }
    if (currency === "USD" && !rate) { toast.error("The USD → EGP rate is missing — set it in Settings → Currencies"); return; }
    setSaving(true);
    try {
      const r = await axios.post(`/api/admin/student/${studentId}/sell`, {
        type: row.type, itemId: row.id, priceId: planId || null, extraDays: Number(extraDays) || 0, amount: n, currency, paymentMethodId: methodId, note: note.trim(),
      });
      toast.success(r?.data?.data?.message || `${row.name} sold`);
      onSold?.();
      onClose();
    } catch (e) {
      toast.error(errText(e, "Could not sell it"));
    } finally {
      setSaving(false);
    }
  };

  const kind = row.type === "course" ? "Course" : row.type === "chapter" ? "Chapter" : "Lesson";
  return (
    <Modal
      title={`Sell to ${studentName}`}
      onClose={() => !saving && onClose()}
      actions={<>
        <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-bold text-gray-500 hover:bg-gray-50">Cancel</button>
        <button type="button" onClick={sell} disabled={saving || !opts || !!opts?.owned} className="a-btn primary !py-2">
          {saving ? "Selling…" : Number.isFinite(n) ? `Sell for ${moneyText(n, currency)}` : "Sell"}
        </button>
      </>}
    >
      <p className="text-[11px] font-extrabold uppercase tracking-wider text-one">{kind}</p>
      <p className="font-bold text-gray-900 mb-3">{row.name}</p>

      {err ? <p className="text-sm text-red-600">{err}</p> : !opts ? <div className="skel h-40" /> : opts.owned ? (
        <p className="text-sm text-amber-700 bg-amber-50 rounded-xl px-3 py-2">{studentName} already has {opts.owned} open — there is nothing to sell.</p>
      ) : (
        <div className="space-y-3">
          {(opts.plans || []).length > 0 ? (
            <div>
              <label className="a-lbl-f">Plan (how long it stays open)</label>
              <select value={planId} onChange={(e) => pickPlan(e.target.value)} className="a-inp">
                {opts.plans.map((p) => <option key={p.id} value={p.id}>{p.label} — {p.days} days — {egpText(p.price)} / {p.priceUsd > 0 ? usdText(p.priceUsd) : "no USD price"}{p.isDefault ? " (default)" : ""}</option>)}
              </select>
            </div>
          ) : <p className="text-xs text-gray-500 bg-gray-50 rounded-xl px-3 py-2">This {kind.toLowerCase()} has no price plan: it opens with no end date (or for the extra days below).</p>}

          <div>
            <label className="a-lbl-f">The student pays in</label>
            <CurrencyButtons value={currency} onChange={pickCurrency} disabled={saving} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="a-lbl-f">Price the student pays ({currency})</label>
              <input type="number" min="0" step={currency === "USD" ? "0.01" : "1"} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={currency === "USD" ? "e.g. 50" : "e.g. 500"} className="a-inp" />
              {plan && (
                <p className="text-[11px] mt-1 text-gray-400">{normal > 0 ? `Normal price ${moneyText(normal, currency)}` : currency === "USD" ? "No USD price set for this plan — type it" : "Normal price 0 EGP"}</p>
              )}
              {plan && Number.isFinite(n) && diff !== 0 && (
                <p className={`text-[11px] font-semibold ${diff < 0 ? "text-green-700" : "text-amber-700"}`}>
                  {diff < 0 ? `${moneyText(-diff, currency)} less than the normal price` : `${moneyText(diff, currency)} more than the normal price`}{n === 0 ? " — free" : ""}
                </p>
              )}
              {currency === "USD" && <UsdHint amount={n} rate={rate} />}
            </div>
            <div>
              <label className="a-lbl-f">Extra days (optional)</label>
              <input type="number" min="0" step="1" inputMode="numeric" value={extraDays} onChange={(e) => setExtraDays(e.target.value.replace(/[^0-9]/g, ""))} placeholder="0" className="a-inp" />
              <p className="text-[11px] text-gray-400 mt-1">{days > 0 ? `Open for ${days} days` : "Open with no end date"}</p>
            </div>
          </div>

          <div>
            <label className="a-lbl-f">Payment method</label>
            <select value={methodId} onChange={(e) => setMethodId(e.target.value)} className={`a-inp ${methodId ? "" : "!border-amber-300"}`}>
              <option value="">Choose how the student paid…</option>
              {(opts.paymentMethods || []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>

          <div>
            <label className="a-lbl-f">Note (optional)</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={150} placeholder="e.g. sibling discount, paid in cash at the centre" className="a-inp" />
          </div>

          <p className="text-[11px] text-gray-400">A completed payment for this price is recorded (Payments, Finance and Reports show it as “Sold by admin”), and the {kind.toLowerCase()} opens for {studentName} at once.</p>
        </div>
      )}
    </Modal>
  );
}
