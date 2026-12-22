import usePost from "@/hooks/usePost";
import { useEffect, useState } from "react";
import { Toaster } from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import logo from "../assets/mathHouseLogo.jpeg";
import MathBackdrop from "@/components/MathBackdrop";

/* Admin sign-in — two sides: a red details panel (left) with the live Cairo time, what the admin runs from
   here and how access works, and the sign-in card (right).
   Always one window: no scrollbar on any screen; on short screens the content scales down,
   on narrow screens / phones the red panel hides and a small logo sits above the card. */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const P = (d) => <path d={d} />;
const AREAS = [
  { title: "Students & assistants", text: "Accounts, packages, wallets, free times", icon: [P("M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"), <circle key="c" cx="9" cy="7" r="4" />, P("M23 21v-2a4 4 0 0 0-3-3.87"), P("M16 3.13a4 4 0 0 1 0 7.75")] },
  { title: "Courses & content", text: "Chapters, lessons, PDFs, sync from Drive", icon: [P("M4 19.5A2.5 2.5 0 0 1 6.5 17H20"), P("M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z")] },
  { title: "Live sessions & planner", text: "Schedule, study plans, teacher cover", icon: [<rect key="r" x="2" y="6" width="14" height="12" rx="2" />, P("M16 10l6-3v10l-6-3")] },
  { title: "Store & packages", text: "Prices for courses, chapters and lessons", icon: [<circle key="a" cx="9" cy="21" r="1" />, <circle key="b" cx="20" cy="21" r="1" />, P("M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6")] },
  { title: "Payments & receipts", text: "Check a receipt, approve to activate", icon: [<rect key="r" x="1" y="4" width="22" height="16" rx="2" />, P("M1 10h22")] },
  { title: "Reports & exports", text: "Students, teachers, payments — CSV", icon: [P("M3 3v18h18"), P("M7 14l4-4 3 3 5-6")] },
];

const cairo = (d) => {
  try {
    return {
      clock: d.toLocaleTimeString("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      today: d.toLocaleDateString("en-GB", { timeZone: "Africa/Cairo", weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    };
  } catch {
    return { clock: d.toLocaleTimeString(), today: d.toLocaleDateString() };
  }
};

const Login = () => {
  const { postData, loading } = usePost();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errEmail, setErrEmail] = useState("");
  const [errPassword, setErrPassword] = useState("");
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const { clock, today } = cairo(now);

  const handleLogin = async (e) => {
    e.preventDefault();
    const eErr = !email.trim() ? "Email is required." : EMAIL_RE.test(email.trim()) ? "" : "Enter a valid email address.";
    const pErr = !password ? "Password is required." : "";
    setErrEmail(eErr);
    setErrPassword(pErr);
    if (eErr || pErr) return;
    try {
      const res = await postData({ email: email.trim(), password }, "/api/admin/auth/login", "Login successfully!");
      localStorage.setItem("token", res.data.token);
      localStorage.setItem("role", "admin");
      // name, role title and permissions for the header and the menu (empty permissions = full access)
      localStorage.setItem("admin_profile", JSON.stringify(res.data.admin || {}));
      navigate("/admin");
    } catch (err) {
      console.error("Login failed. Invalid email or password.");
    }
  };

  const LogoTile = ({ small }) => (
    <div className={`al-tile${small ? " al-tile-sm" : ""}`}><img src={logo} alt="" /></div>
  );

  return (
    <div className="al" dir="ltr">
      <style>{CSS}</style>
      <MathBackdrop />

      {/* Left — details */}
      <section className="al-brand">

        <div className="al-fit al-brand-in">
          <div className="al-top al-rise">
            <div className="al-logo">
              <LogoTile />
              <div>
                <p className="al-name">MathsHouse</p>
                <p className="al-tag">Admin control room</p>
              </div>
            </div>
            <div className="al-clockbox" aria-live="off">
              <p className="al-clock">{clock}</p>
              <p className="al-today">{today} · Cairo</p>
            </div>
          </div>

          <div>
            <p className="al-k al-rise" style={{ animationDelay: ".1s" }}>Everything you run from here</p>
            <div className="al-areas">
              {AREAS.map((a, i) => (
                <div key={a.title} className="al-area al-rise" style={{ animationDelay: `${0.15 + i * 0.07}s` }}>
                  <span className="al-aicon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{a.icon}</svg>
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <p className="al-at">{a.title}</p>
                    <p className="al-as">{a.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="al-needs al-rise" style={{ animationDelay: ".6s" }}>
            <div className="al-needs-h"><span className="al-blink" aria-hidden="true" />Your day starts with <b>Needs attention</b></div>
            <div className="al-needs-row">
              {["Free times to approve", "Low session balances", "Teacher requests", "Receipts to check"].map((t) => (
                <span key={t} className="al-pill">{t}</span>
              ))}
            </div>
          </div>

          <div className="al-security al-rise" style={{ animationDelay: ".7s" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
            <p>Role-based access — each admin sees only what their role allows. A new password signs out every other session.</p>
          </div>
        </div>
      </section>

      {/* Right — sign in */}
      <section className="al-side">
        <div className="al-fit al-side-in">
          <div className="al-mlogo">
            <LogoTile small />
            <p className="al-name" style={{ color: "#111827" }}>MathsHouse <span className="al-mlogo-sub">· Admin</span></p>
          </div>
          <div className="al-card al-rise">
            <form onSubmit={handleLogin} noValidate>
              <p className="al-k2">MathsHouse · Admin</p>
              <h1 className="al-h1">Sign in to the system</h1>
              <p className="al-sub">Admins and assistants only. What you can open depends on your role.</p>

              <label htmlFor="admin-email" className="al-label">Email address<span className="al-req" aria-hidden="true">*</span></label>
              <input
                id="admin-email"
                type="email"
                required
                aria-required="true"
                aria-invalid={!!errEmail}
                autoComplete="username"
                className={`al-field${errEmail ? " bad" : ""}`}
                value={email}
                onChange={(e) => { setEmail(e.target.value); setErrEmail(""); }}
                placeholder="admin@mathshouse.net"
                disabled={loading}
              />
              <p className="al-err" role="alert">{errEmail}</p>

              <label htmlFor="admin-password" className="al-label" style={{ marginTop: 6 }}>Password<span className="al-req" aria-hidden="true">*</span></label>
              <div style={{ position: "relative" }}>
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  required
                  aria-required="true"
                  aria-invalid={!!errPassword}
                  autoComplete="current-password"
                  className={`al-field${errPassword ? " bad" : ""}`}
                  style={{ paddingRight: 64 }}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setErrPassword(""); }}
                  placeholder="Enter your password"
                  disabled={loading}
                />
                <button type="button" className="al-show" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <p className="al-err" role="alert">{errPassword}</p>

              <button type="submit" className="al-btn" disabled={loading}>
                {loading ? (
                  <><span className="al-spin" aria-hidden="true" /> Checking your access…</>
                ) : (
                  <>Sign in
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                  </>
                )}
              </button>
              <p className="al-foot"><span className="al-req" aria-hidden="true">*</span> Required</p>
            </form>
          </div>
        </div>
      </section>

      <Toaster />
    </div>
  );
};

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700&display=swap');
.al{font-family:Inter,system-ui,sans-serif;color:#1f2937;height:100vh;height:100dvh;overflow:hidden;display:flex;position:relative;isolation:isolate;background:#5a0707;text-align:left}
.al *{box-sizing:border-box}
.al p{margin:0}
.al-brand{flex:1 1 640px;min-width:0;position:relative;z-index:1;overflow:hidden;display:flex;align-items:center;justify-content:center;padding:32px 48px;color:#fff}
.al-brand-in{position:relative;width:100%;max-width:620px;display:flex;flex-direction:column;gap:26px}
.al-scan{position:absolute;left:0;right:0;top:0;height:40%;background:linear-gradient(180deg,transparent,rgba(255,255,255,.07),transparent);pointer-events:none;animation:al-scan 7s linear infinite}
.al-orbit{position:absolute;width:560px;height:560px;right:-240px;bottom:-240px;border-radius:50%;border:1px dashed rgba(255,255,255,.18);pointer-events:none;animation:al-orbit 40s linear infinite}
.al-top{display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}
.al-logo{display:flex;align-items:center;gap:12px}
.al-tile{width:46px;height:46px;border-radius:13px;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;padding:3px}
.al-tile img{width:100%;height:100%;object-fit:contain;border-radius:10px}
.al-tile-sm{width:38px;height:38px;border-radius:10px;box-shadow:0 2px 8px rgba(125,10,10,.2)}
.al-name{font-weight:800;font-size:19px}
.al-tag{font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:rgba(255,255,255,.78)}
.al-clockbox{text-align:right}
.al-clock{font-family:'JetBrains Mono',ui-monospace,monospace;font-size:34px;font-weight:700;letter-spacing:-.01em;line-height:1}
.al-today{margin-top:6px!important;font-size:12px;color:rgba(255,255,255,.8)}
.al-k{font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#ffd9d9;margin-bottom:12px!important}
.al-areas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.al-area{display:flex;align-items:center;gap:12px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);border-radius:14px;padding:12px 14px;backdrop-filter:blur(6px);transition:background .25s,transform .25s}
.al-area:hover{background:rgba(255,255,255,.16);transform:translateY(-2px)}
.al-area.al-rise{animation-fill-mode:backwards}
.al-aicon{width:36px;height:36px;border-radius:10px;background:#fff;color:#7d0a0a;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.al-at{font-size:13.5px;font-weight:700}
.al-as{margin-top:2px!important;font-size:11.5px;color:rgba(255,255,255,.78);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.al-needs{background:#fff;color:#1f2937;border-radius:16px;padding:14px 16px}
.al-needs-h{display:flex;align-items:center;gap:10px;font-size:13.5px;color:#374151}
.al-needs-h b{color:#7d0a0a}
.al-needs-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.al-pill{font-size:11.5px;font-weight:700;padding:5px 10px;border-radius:99px;background:#fbeaea;color:#7d0a0a}
.al-blink{width:8px;height:8px;border-radius:50%;background:#16a34a;flex-shrink:0;animation:al-blink 1.6s ease-in-out infinite}
.al-security{display:flex;gap:10px;align-items:flex-start;font-size:12px;line-height:1.5;color:rgba(255,255,255,.82)}
.al-side{flex:1 1 460px;min-width:0;position:relative;z-index:1;display:flex;align-items:center;justify-content:center;padding:24px;overflow:hidden}
.al-side-in{width:100%;max-width:420px}
.al-mlogo{display:none;align-items:center;gap:10px;margin-bottom:16px}
.al-mlogo-sub{font-weight:600;color:#6b7280;font-size:13px}
.al-card{width:100%;background:#fff;border-radius:24px;padding:32px;box-shadow:0 40px 90px rgba(20,0,0,.45),0 0 0 1px rgba(234,209,150,.25)}
.al-k2{font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#7d0a0a;margin-bottom:6px!important}
.al-h1{margin:0 0 6px;font-size:30px;font-weight:800;letter-spacing:-.02em;color:#111827}
.al-sub{margin:0 0 24px!important;font-size:14px;color:#4b5563;line-height:1.5}
.al-label{display:block;font-size:13px;font-weight:600;margin:0 0 6px;color:#1f2937}
.al-req{color:#b91c1c;margin-left:2px}
.al-field{width:100%;height:50px;border:1.5px solid #e5e7eb;border-radius:12px;padding:0 14px;font:inherit;font-size:15px;color:#111827;background:#fff;outline:none;transition:border-color .2s,box-shadow .2s}
.al-field::placeholder{color:#9ca3af}
.al-field:focus{border-color:#7d0a0a;box-shadow:0 0 0 4px rgba(125,10,10,.12)}
.al-field.bad{border-color:#dc2626}
.al-field:disabled{background:#f9fafb}
.al-show{position:absolute;right:4px;top:3px;height:44px;padding:0 12px;border:0;background:none;font:inherit;font-size:12px;font-weight:700;color:#7d0a0a;cursor:pointer}
.al-err{margin-top:6px!important;min-height:18px;font-size:12px;color:#b91c1c}
.al-btn{width:100%;height:50px;margin-top:8px;border:0;border-radius:12px;background:#7d0a0a;color:#fff;font:inherit;font-weight:700;font-size:15px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:10px;transition:background .2s,transform .15s;box-shadow:0 8px 20px rgba(125,10,10,.22)}
.al-btn:hover{background:#5a0707;transform:translateY(-1px)}
.al-btn:disabled{opacity:.8;cursor:wait;transform:none}
.al-foot{margin-top:14px!important;font-size:12px;color:#6b7280;text-align:center}
.al-spin{width:18px;height:18px;border-radius:50%;border:2.5px solid rgba(255,255,255,.4);border-top-color:#fff;animation:al-spin .8s linear infinite}
.al-rise{animation:al-rise .6s cubic-bezier(.2,.8,.2,1) both}
@keyframes al-rise{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
@keyframes al-spin{to{transform:rotate(360deg)}}
@keyframes al-blink{0%,100%{opacity:1}50%{opacity:.3}}
@keyframes al-scan{from{transform:translateY(-100%)}to{transform:translateY(250%)}}
@keyframes al-orbit{to{transform:rotate(360deg)}}
.al-field{height:56px;font-size:16px;padding:0 16px;border-radius:14px}
.al-label{font-size:14px}
.al-show{height:50px;font-size:13px}
.al-btn{height:56px;font-size:16px;border-radius:14px}
.al-sub{font-size:15px}
.al-h1{font-size:32px}
.al-side-in{max-width:460px}
.al-card{padding:36px}
/* bigger when there's room: the whole sign-in grows on large screens (it still never scrolls) */
@media (min-height:880px) and (min-width:1280px){.al-fit{zoom:1.08}}
@media (min-height:980px) and (min-width:1560px){.al-fit{zoom:1.18}}
@media (min-height:1120px) and (min-width:1880px){.al-fit{zoom:1.3}}
@media (min-height:1300px) and (min-width:2300px){.al-fit{zoom:1.5}}
/* one window, never a scrollbar */
@media (max-height:820px){.al-fit{zoom:.94}}
@media (max-height:740px){.al-fit{zoom:.86}}
@media (max-height:660px){.al-fit{zoom:.78}}
@media (max-height:580px){.al-fit{zoom:.7}}
/* narrow screens / phones: the red panel becomes a compact header and the card overlaps it */
@media (max-width:1000px){
  .al{flex-direction:column}
  .al-brand{flex:0 0 auto;padding:18px 20px 64px;align-items:flex-start}
  .al-brand-in{gap:14px;max-width:560px;margin:0 auto}
  .al-tile{width:40px;height:40px;border-radius:11px}
  .al-name{font-size:17px}
  .al-clock{font-size:22px}
  .al-today{font-size:11px}
  .al-k,.al-as,.al-needs,.al-security{display:none!important}
  .al-areas{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
  .al-area{padding:8px 10px;gap:8px;border-radius:12px}
  .al-aicon{width:28px;height:28px;border-radius:8px}
  .al-aicon svg{width:15px;height:15px}
  .al-at{font-size:11.5px;line-height:1.25}
  .al-side{flex:1 1 auto;align-items:flex-start;padding:0 16px 16px;margin-top:-46px}
  .al-side-in{max-width:460px}
}
@media (max-width:520px){
  .al-card{padding:24px 20px}
  .al-areas{grid-template-columns:repeat(3,minmax(0,1fr))}
  .al-area{flex-direction:column;align-items:flex-start;gap:6px}
  .al-top{flex-wrap:nowrap}
  .al-tag,.al-today{display:none}
  .al-clock{font-size:20px}
  .al-h1{font-size:26px}
  .al-sub{margin-bottom:18px!important}
}
@media (max-width:1000px) and (max-height:720px){.al-areas{display:none!important}.al-brand{padding-bottom:58px}}
@media (prefers-reduced-motion:reduce){.al *{animation:none!important;transition:none!important}}
`;

export default Login;
