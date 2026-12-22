import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

/* Live updates. After any change anywhere (a payment approved, a session added, a quiz finished…) the backend sends
   "data:changed" over socket.io — a signal only, never data (Math_house-main/src/socket/live.ts). Pages listen with
   useLive(reload) / onLiveChange(reload) and quietly load again what they show: no refresh button, no page reload.
   Several signals close together → one reload (1.2 s later). A hidden browser tab reloads when it's shown again,
   and after the connection comes back (changes may have been missed while it was down). */

let socket = null;
let token = null;
let timer = null;
let missed = false;
const listeners = new Set();

function fire() {
  if (typeof document !== "undefined" && document.hidden) { missed = true; return; }
  clearTimeout(timer);
  timer = setTimeout(() => listeners.forEach((cb) => { try { cb(); } catch { /* one page's reload never stops the others */ } }), 1200);
}
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => { if (!document.hidden && missed) { missed = false; fire(); } });
}

/** Connect with this login (again only when the login changed); no token → disconnect. */
export function startLive(url, currentToken) {
  if (!currentToken) { stopLive(); return; }
  if (socket && token === currentToken) return;
  stopLive();
  token = currentToken;
  socket = io(url, { auth: { token }, reconnectionDelayMax: 30000 });
  let once = false;
  socket.on("connect", () => { if (once) fire(); once = true; });
  socket.on("data:changed", fire);
  // an expired / changed login: stop trying (the site sends the person to sign in again)
  socket.on("connect_error", (e) => { if (/Authentication/i.test(e?.message || "")) stopLive(); });
}

export function stopLive() {
  if (socket) { socket.removeAllListeners(); socket.disconnect(); }
  socket = null;
  token = null;
}

/** Call cb after each change (debounced); returns the unsubscribe function. */
export function onLiveChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** React: run reload() after each change while the component is on screen. */
export function useLive(reload) {
  const ref = useRef(reload);
  ref.current = reload;
  useEffect(() => onLiveChange(() => ref.current?.()), []);
}

/** React: a number that goes up after each change — add it to an effect's dependencies to load again. */
export function useLiveTick() {
  const [n, setN] = useState(0);
  useEffect(() => onLiveChange(() => setN((x) => x + 1)), []);
  return n;
}
