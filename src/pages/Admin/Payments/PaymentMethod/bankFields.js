// "Bank transfer details" of a payment method (Add / Edit forms): the account students send money to.
// Shown to the student at checkout with copy buttons. Leave them empty for InstaPay, Vodafone Cash, Paymob…
// Abroad, the student is asked to send the price in the account currency (e.g. USD) — see the backend's
// utils/bankDetails.ts and utils/region.ts.

const SECTION = "Bank transfer details (shown to the student)";

const BANK = [
  ["bankName", "Bank name", "e.g. Banque Misr"],
  ["accountName", "Account holder (beneficiary) name", "Exactly as written on the account"],
  ["accountNumber", "Account number", "Account number"],
  ["iban", "IBAN", "e.g. EG38 0019 0005 0000 0000 2631 8000 2"],
  ["swift", "SWIFT / BIC code", "e.g. BMISEGCXXXX"],
  ["bankAddress", "Bank / branch address", "Branch name and address"],
  ["note", "Note for the student", "e.g. Write your email in the transfer reference"],
];

/** currencies: the list from /api/admin/paymentMethod/selectionCurrency */
export const bankFields = (currencies = []) => [
  ...BANK.map(([name, label, placeholder]) => ({ name, label, type: "text", placeholder, section: SECTION })),
  {
    name: "accountCurrency",
    label: "Account currency (what students abroad send)",
    type: "select",
    options: [
      { label: "— not set (the student's own currency)", value: "" },
      ...currencies.map((c) => ({ label: `${c.code} — ${c.name}`, value: c.code })),
    ],
    section: SECTION,
  },
];

/** form values → request body fields */
export const bankPayload = (f) => ({
  bankDetails: Object.fromEntries(BANK.map(([k]) => [k, (f[k] || "").trim()]).filter(([, v]) => v)),
  accountCurrency: f.accountCurrency || null,
});

/** stored method → form values */
export const bankInitial = (m) => ({
  ...Object.fromEntries(BANK.map(([k]) => [k, m?.bankDetails?.[k] || ""])),
  accountCurrency: m?.accountCurrency || "",
});
