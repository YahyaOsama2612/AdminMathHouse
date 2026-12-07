import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as tus from "tus-js-client";
import { toast } from "react-hot-toast";
import { CloudUpload, Loader2, CheckCircle2, AlertTriangle, X } from "lucide-react";
import api from "@/api/api";
import { errText } from "@/components/admin/kit";

/* Long jobs that keep going while the admin moves between pages, shown in a bar at the top of every admin page:
   - "upload": a course folder from the PC → the Drive (Sync from a folder on your PC)
   - "sync":   "Add to course" running on the server (POST …/drive-sync/apply-job, then GET …/jobs/:id)
   Closing the browser tab stops an upload (the files are on this computer) — the page asks first. A server job goes
   on whatever the browser does. */

const Ctx = createContext(null);
export const useBackgroundTasks = () => useContext(Ctx);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** try a few times (a dropped connection shouldn't lose a file) */
async function withRetry(fn, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      const status = err?.response?.status;
      if (status && status >= 400 && status < 500) break; // the server said no: trying again won't help
      await wait(1500 * (i + 1));
    }
  }
  throw last;
}

function sendVideo(file, creds, title, onBytes) {
  return new Promise((resolve, reject) => {
    const up = new tus.Upload(file, {
      endpoint: "https://video.bunnycdn.com/tusupload",
      retryDelays: [0, 1000, 3000, 5000, 10000, 20000],
      chunkSize: 5 * 1024 * 1024,
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: { filename: file.name, filetype: file.type, title },
      headers: {
        AuthorizationSignature: creds.signature,
        AuthorizationExpire: String(creds.expirationTime),
        VideoId: creds.videoId,
        LibraryId: String(creds.libraryId),
      },
      onError: reject,
      onProgress: (sent) => onBytes(sent),
      onSuccess: resolve,
    });
    up.start();
  });
}

const titleOf = (name) => name.replace(/\.[^.]+$/, "") || name;

export function BackgroundTasksProvider({ children }) {
  const [tasks, setTasks] = useState([]);
  const stops = useRef(new Set());
  const update = useCallback((id, patch) => setTasks((list) => list.map((t) => (t.id === id ? { ...t, ...patch } : t))), []);
  const dismiss = useCallback((id) => setTasks((list) => list.filter((t) => t.id !== id)), []);
  const stop = useCallback((id) => { stops.current.add(id); update(id, { stopping: true }); }, [update]);

  // closing the tab while files are being sent stops them: ask first
  const uploading = tasks.some((t) => t.kind === "upload" && t.status === "running");
  useEffect(() => {
    if (!uploading) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [uploading]);

  /** upload a picked PC folder into the Drive; resolves when done (also fine to ignore and leave the page) */
  const startPcUpload = useCallback(async ({ picked, target }) => {
    const id = `up-${Date.now()}`;
    const task = {
      id, kind: "upload", status: "running", label: `Uploading "${picked.root}" to the Drive`,
      done: 0, total: picked.usable.length, bytes: 0, totalBytes: picked.bytes, now: "", sent: 0, already: 0, failed: [],
      folder: null, root: picked.root, target,
    };
    setTasks((list) => [...list.filter((t) => !(t.kind === "upload" && t.root === picked.root && t.status !== "running")), task]);
    const s = { ...task, failed: [] };
    const push = () => update(id, { done: s.done, bytes: s.bytes, now: s.now, sent: s.sent, already: s.already, failed: [...s.failed] });

    const folderIds = new Map();
    const folderFor = (parts) => {
      const key = parts.join("/");
      if (!folderIds.has(key)) {
        folderIds.set(key, withRetry(() => api.post("/api/admin/courses/drive-sync/upload/folder", { path: parts })).then((r) => r.data?.data?.folderId));
      }
      return folderIds.get(key);
    };
    let rootId;
    try {
      rootId = await folderFor([picked.root]);
      update(id, { folder: { id: rootId, name: picked.root } });
    } catch (err) {
      update(id, { status: "failed", error: errText(err, "Could not make the folder in the Drive") });
      return null;
    }

    const one = async (e) => {
      if (stops.current.has(id)) return;
      const title = titleOf(e.file.name);
      s.now = e.path;
      push();
      try {
        const folderId = await folderFor(e.folder);
        if (e.kind === "video") {
          const r = await withRetry(() => api.post("/api/admin/courses/drive-sync/upload/video", { folderId, title }));
          const d = r.data?.data || {};
          if (d.exists) s.already++;
          else {
            const base = s.bytes;
            await sendVideo(e.file, d.uploadCredentials, title, (sent) => { s.bytes = base + sent; push(); });
            await withRetry(() => api.post("/api/admin/courses/drive-sync/upload/video/done", { bunnyGuid: d.bunnyGuid }));
            s.sent++;
          }
        } else {
          const r = await withRetry(() => {
            const form = new FormData();
            form.append("file", e.file);
            form.append("folderId", folderId);
            form.append("title", title);
            return api.post("/api/admin/courses/drive-sync/upload/file", form, { headers: { "Content-Type": "multipart/form-data" }, timeout: 0 });
          });
          if (r.data?.data?.exists) s.already++; else s.sent++;
        }
      } catch (err) {
        s.failed.push({ path: e.path, why: errText(err, "upload failed") });
      } finally {
        s.done++;
        if (e.kind !== "video") s.bytes += e.file.size;
        push();
      }
    };

    // PDFs / PowerPoints / images 3 at a time, then videos one by one
    const small = picked.usable.filter((e) => e.kind !== "video");
    const big = picked.usable.filter((e) => e.kind === "video");
    let i = 0;
    await Promise.all(Array.from({ length: 3 }, async () => { while (i < small.length && !stops.current.has(id)) await one(small[i++]); }));
    for (const e of big) { if (stops.current.has(id)) break; await one(e); }

    const stopped = stops.current.has(id);
    stops.current.delete(id);
    update(id, { status: stopped ? "stopped" : "done", now: "", stopping: false });
    if (stopped) toast("Upload stopped — choose the folder again to send the rest", { icon: "⏸️" });
    else toast.success(`"${picked.root}" is in the Drive: ${s.sent} sent, ${s.already} already there${s.failed.length ? `, ${s.failed.length} failed` : ""}`);
    return stopped ? null : { folder: { id: rootId, name: picked.root }, target };
  }, [update]);

  /** "Add to course" on the server; resolves with the result (or throws) */
  const startSyncJob = useCallback(async ({ body, courseName, folder }) => {
    const id = `sync-${Date.now()}`;
    setTasks((list) => [...list, { id, kind: "sync", status: "running", label: `Adding "${folder.name}" to ${courseName}`, folder, seconds: 0 }]);
    try {
      const r = await api.post("/api/admin/courses/drive-sync/apply-job", body);
      const jobId = r.data?.data?.jobId;
      for (;;) {
        await wait(2000);
        let j;
        try {
          j = (await api.get(`/api/admin/courses/drive-sync/jobs/${jobId}`)).data?.data;
        } catch (err) {
          if (err?.response?.status === 404) throw err; // the server restarted: the job is gone
          continue; // a dropped connection: keep asking
        }
        update(id, { seconds: j.seconds });
        if (j.status === "done") {
          update(id, { status: "done", result: j.result, label: j.result?.message || `Added to ${courseName}` });
          toast.success(j.result?.message || "Added");
          return j.result;
        }
        if (j.status === "failed") throw new Error(j.error || "Could not add from the Drive");
      }
    } catch (err) {
      const msg = errText(err, "Could not add from the Drive");
      update(id, { status: "failed", error: msg });
      toast.error(msg);
      throw err;
    }
  }, [update]);

  const value = useMemo(() => ({ tasks, startPcUpload, startSyncJob, stop, dismiss }), [tasks, startPcUpload, startSyncJob, stop, dismiss]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The bar at the top of every admin page while something runs (and its result once it's done). */
export function BackgroundBar() {
  const ctx = useBackgroundTasks();
  const navigate = useNavigate();
  if (!ctx || !ctx.tasks.length) return null;
  return (
    <div className="shrink-0 bg-white border-b border-gray-100 divide-y divide-gray-100" role="status" aria-live="polite">
      {ctx.tasks.map((t) => {
        const pct = t.kind === "upload" && t.totalBytes ? Math.min(100, Math.round((t.bytes / t.totalBytes) * 100)) : null;
        const running = t.status === "running";
        const Icon = running ? (t.kind === "upload" ? CloudUpload : Loader2) : t.status === "done" ? CheckCircle2 : AlertTriangle;
        const tone = running ? "text-one" : t.status === "done" ? "text-green-600" : "text-amber-600";
        return (
          <div key={t.id} className="px-4 sm:px-6 lg:px-8 py-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <Icon size={16} className={`${tone} shrink-0 ${running && t.kind === "sync" ? "animate-spin" : ""}`} />
              <span className="font-bold text-gray-800 min-w-0 truncate max-w-[60vw]">{t.label}</span>
              {t.kind === "upload" && (
                <span className="text-gray-500">
                  {t.done} of {t.total} files{pct != null ? ` · ${pct}%` : ""}{t.already ? ` · ${t.already} already there` : ""}
                  {t.failed?.length ? <span className="text-red-600 font-semibold"> · {t.failed.length} failed</span> : null}
                </span>
              )}
              {t.kind === "sync" && running && <span className="text-gray-500">working on the server{t.seconds ? ` · ${t.seconds}s` : ""} — you can leave this page</span>}
              {t.status === "stopped" && <span className="text-amber-700 font-semibold">stopped</span>}
              {t.error && <span className="text-red-600 font-semibold truncate max-w-[50vw]">{t.error}</span>}
              <span className="ml-auto flex items-center gap-2">
                {running && t.kind === "upload" && (
                  <button type="button" onClick={() => ctx.stop(t.id)} disabled={t.stopping} className="font-bold text-gray-600 hover:text-red-600 disabled:opacity-50">
                    {t.stopping ? "Stopping…" : "Stop"}
                  </button>
                )}
                {t.kind === "upload" && t.status === "done" && t.folder && (
                  <button type="button" className="font-bold text-one hover:underline"
                    onClick={() => { ctx.dismiss(t.id); navigate(`/admin/courses/drive-sync?folder=${t.folder.id}&course=${encodeURIComponent(t.target || "")}`); }}>
                    Open the preview →
                  </button>
                )}
                {!running && (
                  <button type="button" onClick={() => ctx.dismiss(t.id)} className="text-gray-400 hover:text-gray-700" aria-label="Close"><X size={15} /></button>
                )}
              </span>
            </div>
            {t.kind === "upload" && running && (
              <div className="mt-1.5 h-1.5 rounded-full bg-gray-100 overflow-hidden"><div className="h-full bg-one transition-all" style={{ width: `${pct ?? 0}%` }} /></div>
            )}
            {t.kind === "sync" && running && <div className="mt-1.5 h-1.5 rounded-full bg-gray-100 overflow-hidden"><div className="h-full w-1/3 bg-one animate-pulse" /></div>}
            {t.kind === "upload" && running && t.now && <p className="text-[11px] text-gray-400 mt-1 truncate">{t.now}</p>}
            {t.failed?.length > 0 && !running && (
              <details className="mt-1 text-[11px] text-red-700">
                <summary className="cursor-pointer font-bold">Files that couldn&apos;t be sent</summary>
                <ul className="mt-1 space-y-0.5 max-h-32 overflow-y-auto">{t.failed.map((f) => <li key={f.path}>{f.path} — {f.why}</li>)}</ul>
              </details>
            )}
          </div>
        );
      })}
    </div>
  );
}
