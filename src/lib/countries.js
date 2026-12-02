// Countries with their phone codes, for the phone fields (country code + number).
// `len` = digits of a mobile number without the leading 0, where we know it (checked when saving); otherwise 6–14.
// The region's countries come first, then the rest A→Z.
const TOP = [
  ["EG", "Egypt", "20", [9, 10]],
  ["SA", "Saudi Arabia", "966", [8, 9]],
  ["AE", "United Arab Emirates", "971", [8, 9]],
  ["KW", "Kuwait", "965", [8]],
  ["QA", "Qatar", "974", [8]],
  ["BH", "Bahrain", "973", [8]],
  ["OM", "Oman", "968", [8]],
  ["JO", "Jordan", "962", [9]],
  ["LB", "Lebanon", "961", [7, 8]],
  ["IQ", "Iraq", "964", [10]],
  ["SY", "Syria", "963", [9]],
  ["PS", "Palestine", "970", [9]],
  ["YE", "Yemen", "967", [9]],
  ["LY", "Libya", "218", [9]],
  ["SD", "Sudan", "249", [9]],
  ["TN", "Tunisia", "216", [8]],
  ["DZ", "Algeria", "213", [9]],
  ["MA", "Morocco", "212", [9]],
  ["US", "United States", "1", [10]],
  ["GB", "United Kingdom", "44", [10]],
  ["CA", "Canada", "1", [10]],
];

const REST = [
  ["AF", "Afghanistan", "93"], ["AL", "Albania", "355"], ["AD", "Andorra", "376"], ["AO", "Angola", "244"],
  ["AR", "Argentina", "54"], ["AM", "Armenia", "374"], ["AU", "Australia", "61"], ["AT", "Austria", "43"],
  ["AZ", "Azerbaijan", "994"], ["BD", "Bangladesh", "880"], ["BY", "Belarus", "375"], ["BE", "Belgium", "32"],
  ["BZ", "Belize", "501"], ["BJ", "Benin", "229"], ["BT", "Bhutan", "975"], ["BO", "Bolivia", "591"],
  ["BA", "Bosnia and Herzegovina", "387"], ["BW", "Botswana", "267"], ["BR", "Brazil", "55"], ["BN", "Brunei", "673"],
  ["BG", "Bulgaria", "359"], ["BF", "Burkina Faso", "226"], ["BI", "Burundi", "257"], ["KH", "Cambodia", "855"],
  ["CM", "Cameroon", "237"], ["CV", "Cape Verde", "238"], ["CF", "Central African Republic", "236"], ["TD", "Chad", "235"],
  ["CL", "Chile", "56"], ["CN", "China", "86"], ["CO", "Colombia", "57"], ["KM", "Comoros", "269"],
  ["CG", "Congo", "242"], ["CD", "Congo (DRC)", "243"], ["CR", "Costa Rica", "506"], ["CI", "Côte d'Ivoire", "225"],
  ["HR", "Croatia", "385"], ["CU", "Cuba", "53"], ["CY", "Cyprus", "357"], ["CZ", "Czechia", "420"],
  ["DK", "Denmark", "45"], ["DJ", "Djibouti", "253"], ["DO", "Dominican Republic", "1"], ["EC", "Ecuador", "593"],
  ["SV", "El Salvador", "503"], ["GQ", "Equatorial Guinea", "240"], ["ER", "Eritrea", "291"], ["EE", "Estonia", "372"],
  ["SZ", "Eswatini", "268"], ["ET", "Ethiopia", "251"], ["FJ", "Fiji", "679"], ["FI", "Finland", "358"],
  ["FR", "France", "33"], ["GA", "Gabon", "241"], ["GM", "Gambia", "220"], ["GE", "Georgia", "995"],
  ["DE", "Germany", "49"], ["GH", "Ghana", "233"], ["GR", "Greece", "30"], ["GT", "Guatemala", "502"],
  ["GN", "Guinea", "224"], ["GW", "Guinea-Bissau", "245"], ["GY", "Guyana", "592"], ["HT", "Haiti", "509"],
  ["HN", "Honduras", "504"], ["HK", "Hong Kong", "852"], ["HU", "Hungary", "36"], ["IS", "Iceland", "354"],
  ["IN", "India", "91"], ["ID", "Indonesia", "62"], ["IR", "Iran", "98"], ["IE", "Ireland", "353"],
  ["IT", "Italy", "39"], ["JM", "Jamaica", "1"], ["JP", "Japan", "81"], ["KZ", "Kazakhstan", "7"],
  ["KE", "Kenya", "254"], ["KG", "Kyrgyzstan", "996"], ["LA", "Laos", "856"], ["LV", "Latvia", "371"],
  ["LS", "Lesotho", "266"], ["LR", "Liberia", "231"], ["LI", "Liechtenstein", "423"], ["LT", "Lithuania", "370"],
  ["LU", "Luxembourg", "352"], ["MO", "Macau", "853"], ["MG", "Madagascar", "261"], ["MW", "Malawi", "265"],
  ["MY", "Malaysia", "60"], ["MV", "Maldives", "960"], ["ML", "Mali", "223"], ["MT", "Malta", "356"],
  ["MR", "Mauritania", "222"], ["MU", "Mauritius", "230"], ["MX", "Mexico", "52"], ["MD", "Moldova", "373"],
  ["MC", "Monaco", "377"], ["MN", "Mongolia", "976"], ["ME", "Montenegro", "382"], ["MZ", "Mozambique", "258"],
  ["MM", "Myanmar", "95"], ["NA", "Namibia", "264"], ["NP", "Nepal", "977"], ["NL", "Netherlands", "31"],
  ["NZ", "New Zealand", "64"], ["NI", "Nicaragua", "505"], ["NE", "Niger", "227"], ["NG", "Nigeria", "234"],
  ["KP", "North Korea", "850"], ["MK", "North Macedonia", "389"], ["NO", "Norway", "47"], ["PK", "Pakistan", "92"],
  ["PA", "Panama", "507"], ["PG", "Papua New Guinea", "675"], ["PY", "Paraguay", "595"], ["PE", "Peru", "51"],
  ["PH", "Philippines", "63"], ["PL", "Poland", "48"], ["PT", "Portugal", "351"], ["PR", "Puerto Rico", "1"],
  ["RO", "Romania", "40"], ["RU", "Russia", "7"], ["RW", "Rwanda", "250"], ["SN", "Senegal", "221"],
  ["RS", "Serbia", "381"], ["SC", "Seychelles", "248"], ["SL", "Sierra Leone", "232"], ["SG", "Singapore", "65"],
  ["SK", "Slovakia", "421"], ["SI", "Slovenia", "386"], ["SO", "Somalia", "252"], ["ZA", "South Africa", "27"],
  ["KR", "South Korea", "82"], ["SS", "South Sudan", "211"], ["ES", "Spain", "34"], ["LK", "Sri Lanka", "94"],
  ["SR", "Suriname", "597"], ["SE", "Sweden", "46"], ["CH", "Switzerland", "41"], ["TW", "Taiwan", "886"],
  ["TJ", "Tajikistan", "992"], ["TZ", "Tanzania", "255"], ["TH", "Thailand", "66"], ["TG", "Togo", "228"],
  ["TT", "Trinidad and Tobago", "1"], ["TR", "Türkiye", "90"], ["TM", "Turkmenistan", "993"], ["UG", "Uganda", "256"],
  ["UA", "Ukraine", "380"], ["UY", "Uruguay", "598"], ["UZ", "Uzbekistan", "998"], ["VE", "Venezuela", "58"],
  ["VN", "Vietnam", "84"], ["ZM", "Zambia", "260"], ["ZW", "Zimbabwe", "263"],
];

const flagOf = (iso) => String.fromCodePoint(...[...iso].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

export const COUNTRIES = [
  ...TOP.map(([iso, name, dial, len]) => ({ iso, name, dial, len, flag: flagOf(iso) })),
  ...REST.sort((a, b) => a[1].localeCompare(b[1])).map(([iso, name, dial]) => ({ iso, name, dial, len: null, flag: flagOf(iso) })),
];
export const DEFAULT_COUNTRY = "EG";
export const countryByIso = (iso) => COUNTRIES.find((c) => c.iso === iso) || COUNTRIES[0];

/** Split a saved phone into { iso, number }: "+966512345678" → SA / "512345678"; "01012345678" → EG / "1012345678". */
export function splitPhone(value, fallbackIso = DEFAULT_COUNTRY) {
  const raw = String(value || "").trim();
  if (!raw) return { iso: fallbackIso, number: "" };
  let digits = raw.replace(/\D/g, "");
  const international = raw.startsWith("+") || digits.startsWith("00");
  if (digits.startsWith("00")) digits = digits.slice(2);
  // an old Egyptian number saved without its 0 ("1012345678"): Egypt, not a +1 country
  if (!international && /^1[0-25]\d{8}$/.test(digits)) return { iso: "EG", number: digits };
  // a code at the start: always when written with + / 00; without them only for countries whose number length we
  // know and when the rest has exactly that length (so a local number isn't mistaken for a far-away country)
  const byLongestCode = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length);
  for (const c of byLongestCode) {
    if (!digits.startsWith(c.dial)) continue;
    const rest = digits.slice(c.dial.length).replace(/^0/, "");
    if (international || (!digits.startsWith("0") && c.len && c.len.includes(rest.length))) {
      // shared codes (+1, +7): keep the country picked before if it has the same code
      const iso = countryByIso(fallbackIso).dial === c.dial ? fallbackIso : c.iso;
      return { iso, number: rest };
    }
  }
  // a local number ("010…", "05…"): the country picked before (Egypt by default), without the leading 0
  return { iso: fallbackIso, number: digits.replace(/^0+/, "") };
}

/** Full phone to save: "+" + code + number (no leading 0). Empty when there's no number. */
export const joinPhone = (iso, number) => {
  const n = String(number || "").replace(/\D/g, "").replace(/^0+/, "");
  return n ? `+${countryByIso(iso).dial}${n}` : "";
};

/** Error text for a phone, or "" when it's fine. */
export function phoneError(value, { required = false } = {}) {
  const { iso, number } = splitPhone(value);
  if (!number) return required ? "This field is required" : "";
  const c = countryByIso(iso);
  if (c.len && !c.len.includes(number.length)) {
    const want = c.len.join(" or ");
    return `${c.name} numbers have ${want} digits after +${c.dial} (you wrote ${number.length})`;
  }
  if (number.length < 6 || number.length > 14) return "Enter a valid phone number";
  return "";
}
