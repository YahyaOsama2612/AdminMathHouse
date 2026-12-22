import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import api from "../api/api";
import { onLiveChange } from "../utils/live";

/** GET `url` → { data, loading, error, refetch }. It also loads again by itself after a change anywhere (live
 *  updates) — pass { live: false } where that must never happen (an exam in progress). */
export default function useGet(url, { live = true } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const last = useRef(""); // what's on screen, to skip live reloads that bring nothing new

  // { silent: true } = a live reload (utils/live.js): no loading state, no error toast — the page just updates
  const fetchData = useCallback(async (opts) => {
    const silent = opts?.silent === true;
    if (!url) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }
    try {
      if (!silent) setLoading(true);
      const res = await api.get(url);
      const text = JSON.stringify(res.data ?? null);
      // a live reload with nothing new changes nothing (so a form filled from this data is never reset)
      if (silent && text === last.current) return;
      last.current = text;
      setData(res.data);
      setError(null);
    } catch (err) {
      const rawError =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        "Request failed";

      const errorMsg =
        typeof rawError === "object" && rawError !== null
          ? rawError.message || JSON.stringify(rawError)
          : String(rawError);

      if (silent) return; // keep what's on screen
      setError(errorMsg);
      toast.error(errorMsg);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // something changed somewhere → load this again quietly
  useEffect(() => (live ? onLiveChange(() => { if (url) fetchData({ silent: true }); }) : undefined), [fetchData, url, live]);

  return { data, loading, error, refetch: fetchData };
}
