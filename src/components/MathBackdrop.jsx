/* MathsHouse sign-in backdrop — fills the whole screen behind the sign-in card, on every size:
   deep maroon, a notebook grid that drifts, maths symbols floating up and turning slowly, and a gold
   graph line that draws itself with a point riding along it. Pure CSS/SVG, no libraries.
   The same file is in the admin, student, teacher and parent sites (each keeps its own copy). */

// [symbol, left %, top %, size px, gold?, seconds, delay]
const GLYPHS = [
  ["π", 6, 14, 96, true, 16, 0], ["√x", 78, 8, 54, false, 14, -3], ["Σ", 88, 58, 88, true, 18, -6],
  ["∫", 14, 66, 82, false, 15, -2], ["x²", 46, 6, 40, false, 12, -5], ["Δ", 64, 74, 60, false, 17, -8],
  ["θ", 30, 36, 34, true, 13, -4], ["∞", 54, 46, 46, false, 19, -1], ["÷", 92, 30, 36, false, 11, -7],
  ["≈", 4, 42, 38, false, 14, -9], ["f(x)", 70, 34, 30, true, 16, -2], ["y=mx+b", 22, 88, 26, false, 18, -10],
  ["a²+b²", 40, 80, 28, true, 15, -6], ["%", 84, 88, 44, false, 12, -3], ["sin", 60, 18, 26, false, 14, -11],
  ["∠", 34, 14, 42, false, 17, -5], ["±", 8, 88, 40, true, 13, -8], ["log", 96, 76, 24, false, 16, -4],
];

// a rising, wavy "score" line across the lower half of the screen (viewBox 1600×900)
const CURVE = "M-20 880 C 180 850, 300 890, 460 830 S 760 760, 900 785 S 1180 690, 1320 650 S 1520 560, 1640 520";
const CURVE2 = "M-20 170 C 240 120, 420 210, 640 150 S 1000 60, 1220 110 S 1500 40, 1640 20";

export default function MathBackdrop() {
  return (
    <div className="mb-root" aria-hidden="true">
      <style>{CSS}</style>
      <div className="mb-grid" />
      <div className="mb-glow mb-glow-a" />
      <div className="mb-glow mb-glow-b" />
      <svg className="mb-plot" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
        <path d={CURVE2} className="mb-line2" />
        <path id="mb-curve" d={CURVE} className="mb-line" />
        {[[460, 830], [900, 785], [1320, 650]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="7" className="mb-node" style={{ animationDelay: `${1.2 + i * 0.5}s` }} />
        ))}
        <circle r="9" className="mb-rider">
          <animateMotion dur="9s" repeatCount="indefinite" rotate="auto" begin="2.6s"><mpath href="#mb-curve" /></animateMotion>
        </circle>
      </svg>
      {GLYPHS.map(([g, x, y, size, gold, dur, delay], i) => (
        <span key={i} className={`mb-glyph${gold ? " mb-gold" : ""}`}
          style={{ left: `${x}%`, top: `${y}%`, fontSize: `clamp(${Math.round(size * 0.55)}px, ${(size / 13).toFixed(2)}vw, ${size}px)`, animationDuration: `${dur}s`, animationDelay: `${delay}s` }}>{g}</span>
      ))}
      <div className="mb-vignette" />
    </div>
  );
}

const CSS = `
.mb-root{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;background:
  radial-gradient(1100px 760px at 12% 8%, #96151a 0%, rgba(150,21,26,0) 62%),
  radial-gradient(900px 700px at 92% 96%, #320303 0%, rgba(50,3,3,0) 60%),
  linear-gradient(160deg,#7d0a0a 0%,#5a0707 55%,#3e0505 100%)}
.mb-grid{position:absolute;inset:-60px;background-image:
  linear-gradient(rgba(234,209,150,.075) 1px,transparent 1px),
  linear-gradient(90deg,rgba(234,209,150,.075) 1px,transparent 1px),
  linear-gradient(rgba(234,209,150,.06) 1px,transparent 1px),
  linear-gradient(90deg,rgba(234,209,150,.06) 1px,transparent 1px);
  background-size:28px 28px,28px 28px,140px 140px,140px 140px;animation:mb-pan 50s linear infinite}
.mb-glow{position:absolute;border-radius:50%;filter:blur(70px)}
.mb-glow-a{width:520px;height:520px;left:-120px;top:-140px;background:rgba(234,209,150,.16);animation:mb-drift 22s ease-in-out infinite alternate}
.mb-glow-b{width:460px;height:460px;right:-120px;bottom:-160px;background:rgba(255,90,90,.14);animation:mb-drift 26s ease-in-out infinite alternate-reverse}
.mb-plot{position:absolute;inset:0;width:100%;height:100%}
.mb-line{fill:none;stroke:#ead196;stroke-width:3.5;stroke-linecap:round;stroke-dasharray:2400;stroke-dashoffset:2400;animation:mb-draw 3.2s cubic-bezier(.45,.05,.2,1) .3s forwards;filter:drop-shadow(0 0 10px rgba(234,209,150,.45))}
.mb-line2{fill:none;stroke:rgba(255,255,255,.16);stroke-width:2;stroke-dasharray:8 10;animation:mb-dash 30s linear infinite}
.mb-node{fill:#5a0707;stroke:#ead196;stroke-width:3;opacity:0;transform-box:fill-box;transform-origin:center;animation:mb-pop .5s cubic-bezier(.2,.8,.2,1.4) forwards}
.mb-rider{fill:#ead196;filter:drop-shadow(0 0 12px rgba(234,209,150,.9))}
.mb-glyph{position:absolute;font-family:Georgia,'Times New Roman',serif;font-weight:700;line-height:1;color:rgba(255,255,255,.085);white-space:nowrap;animation:mb-float ease-in-out infinite alternate;will-change:transform}
.mb-gold{color:rgba(234,209,150,.2)}
.mb-vignette{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 55%,rgba(20,0,0,.35) 100%)}
@keyframes mb-pan{to{transform:translate(140px,140px)}}
@keyframes mb-drift{to{transform:translate(120px,80px) scale(1.15)}}
@keyframes mb-draw{to{stroke-dashoffset:0}}
@keyframes mb-dash{to{stroke-dashoffset:-360}}
@keyframes mb-pop{from{opacity:0;transform:scale(.2)}to{opacity:1;transform:scale(1)}}
@keyframes mb-float{0%{transform:translateY(0) rotate(-6deg)}100%{transform:translateY(-34px) rotate(8deg)}}
@media (max-width:700px){.mb-glow-a,.mb-glow-b{width:320px;height:320px}}
@media (prefers-reduced-motion:reduce){
  .mb-grid,.mb-glow,.mb-line2,.mb-glyph{animation:none!important}
  .mb-line{animation:none!important;stroke-dashoffset:0}
  .mb-node{animation:none!important;opacity:1}
  .mb-rider{display:none}
}
`;
