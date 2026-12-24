import React, { useEffect, useRef, useState } from "react";
import api from "../api/api";
import { toast } from "react-hot-toast";

const SEARCH_DEBOUNCE_MS = 400;

/** Live sessions left → badge colours (0 = red, 1 = amber, more = green). */
const balanceTone = (n) => (n <= 0 ? "bg-red-50 text-red-700 border-red-200" : n === 1 ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-green-50 text-green-700 border-green-200");
const BalanceBadge = ({ n }) => (
  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${balanceTone(n)}`}
    title={n <= 0 ? "No live sessions left — give free sessions, or the session will be unpaid" : `${n} live session${n === 1 ? "" : "s"} left`}>
    {n <= 0 ? "0 left" : `${n} left`}
  </span>
);

// showBalance: show each student's live sessions left (create / edit session) so admin can give free sessions first
const SearchStudents = ({ value = [], onChange, error, limit = 10, showBalance = false }) => {
  const [students, setStudents] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit,
    totalPages: 1,
  });
  const [searchInput, setSearchInput] = useState(""); // اللي بيتكتب في الـ input
  const [q, setQ] = useState(""); // اللي بيتبعت للباك اند بعد الـ debounce
  const [loading, setLoading] = useState(false);

  // كل طالب ظهر في أي صفحة بنحفظه هنا، عشان نقدر نبعت اسمه مع الـ onChange
  // حتى لو المستخدم راح لصفحة تانية
  const knownStudentsRef = useRef(new Map());
  // عشان لو request قديم رجع متأخر مايغطيش على نتيجة أحدث
  const requestIdRef = useRef(0);
  // students already selected (e.g. when editing a session) may not be on the loaded page —
  // fetch their names once so the chips show who they are instead of "+N more"
  const askedRef = useRef(new Set());
  const [, setNamesVersion] = useState(0);
  useEffect(() => {
    const missing = value.filter((id) => id && !knownStudentsRef.current.has(id) && !askedRef.current.has(id));
    if (!missing.length) return;
    missing.forEach((id) => askedRef.current.add(id));
    api.get("/api/admin/groups/search-students", { params: { ids: missing.join(",") } })
      .then((res) => {
        (res?.data?.data?.data || []).forEach((st) => knownStudentsRef.current.set(st.value, st));
        setNamesVersion((v) => v + 1);
      })
      .catch(() => missing.forEach((id) => askedRef.current.delete(id)));
  }, [value]);

  const [refreshing, setRefreshing] = useState(false);
  const refreshBalances = async () => {
    if (!value.length) return;
    setRefreshing(true);
    try {
      const res = await api.get("/api/admin/groups/search-students", { params: { ids: value.join(",") } });
      (res?.data?.data?.data || []).forEach((st) => knownStudentsRef.current.set(st.value, { ...knownStudentsRef.current.get(st.value), ...st }));
      setStudents((list) => list.map((st) => knownStudentsRef.current.get(st.value) || st));
      setNamesVersion((v) => v + 1);
    } catch {
      toast.error("Could not refresh the balances — try again");
    } finally {
      setRefreshing(false);
    }
  };

  // 🔹 Debounce للبحث: مابنبعتش request مع كل حرف
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(searchInput.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    fetchStudents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, q, limit]);

  const fetchStudents = async () => {
    const requestId = ++requestIdRef.current;
    try {
      setLoading(true);

      const res = await api.get("/api/admin/groups/search-students", {
        params: { page, limit, q },
      });

      if (requestId !== requestIdRef.current) return; // response قديم

      const responseData = res?.data?.data || {};
      const list = responseData.data || [];
      const p = responseData.pagination || {};

      list.forEach((s) => knownStudentsRef.current.set(s.value, s));

      const totalPages = Math.max(1, Number(p.totalPages) || 1);
      setStudents(list);
      setPagination({
        total: Number(p.total) || 0,
        page: Number(p.page) || page,
        limit: Number(p.limit) || limit,
        totalPages,
      });

      // لو الصفحة الحالية بقت أكبر من عدد الصفحات (مثلاً النتايج قلّت)
      if (page > totalPages) setPage(totalPages);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      console.error("Error fetching students:", err);
      setStudents([]);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  };

  // بيبعت الـ ids زي الأول، وكمان الطلاب المختارين { id, name } كـ argument تاني
  const emitChange = (ids) => {
    const selected = ids.map((id) => {
      const s = knownStudentsRef.current.get(id);
      return {
        id,
        name: s?.label ? String(s.label).replace(/\s+/g, " ").trim() : "",
        nickname: s?.nickname || "",
        email: s?.email || "",
      };
    });
    onChange(ids, selected);
  };

  const toggleSelect = (id) => {
    if (value.includes(id)) {
      emitChange(value.filter((item) => item !== id));
    } else {
      emitChange([...value, id]);
    }
  };

  const isChecked = (id) => value.includes(id);

  // تحديد/إلغاء كل طلاب الصفحة الحالية
  const pageIds = students.map((s) => s.value);
  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => value.includes(id));
  const togglePage = () => {
    if (allPageSelected) {
      emitChange(value.filter((id) => !pageIds.includes(id)));
    } else {
      emitChange([...new Set([...value, ...pageIds])]);
    }
  };

  const { total, totalPages } = pagination;
  const from = total === 0 ? 0 : (page - 1) * pagination.limit + 1;
  const to = Math.min(page * pagination.limit, total);
  const canPrev = page > 1 && !loading;
  const canNext = page < totalPages && !loading;

  return (
    <div className="w-full bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-700">
          Select Students
        </h3>

        <span className="px-3 py-1 text-xs font-medium bg-indigo-50 text-indigo-600 rounded-full">
          {value.length} Selected
        </span>
      </div>

      {/* who is selected — names with a remove button */}
      {value.length > 0 && (() => {
        const named = value.map((id) => {
          const k = knownStudentsRef.current.get(id);
          return { id, name: String(k?.label || "").replace(/\s+/g, " ").trim(), balance: k?.liveBalance };
        });
        const unknown = named.filter((s) => !s.name).length;
        const empty = showBalance ? named.filter((s) => s.name && typeof s.balance === "number" && s.balance <= 0) : [];
        return (
          <>
          <div className="-mt-3 flex flex-wrap items-center gap-1.5" aria-label="Selected students">
            {named.filter((s) => s.name).map((s) => (
              <span key={s.id} className={`inline-flex items-center gap-1 max-w-full rounded-full border text-xs font-semibold pl-2.5 pr-1 py-1 ${showBalance && typeof s.balance === "number" && s.balance <= 0 ? "bg-red-50 border-red-200 text-red-700" : "bg-indigo-50 border-indigo-100 text-indigo-700"}`}>
                <span className="truncate">{s.name}</span>
                {showBalance && typeof s.balance === "number" && <span className="opacity-80 whitespace-nowrap">· {s.balance <= 0 ? "0 left" : `${s.balance} left`}</span>}
                <button type="button" onClick={() => toggleSelect(s.id)} className="w-4 h-4 rounded-full hover:bg-indigo-100 flex items-center justify-center shrink-0" aria-label={`Remove ${s.name}`} title="Remove">×</button>
              </span>
            ))}
            {unknown > 0 && <span className="text-xs text-slate-400">+{unknown} more</span>}
            {value.length > 1 && (
              <button type="button" onClick={() => emitChange([])} className="text-xs font-semibold text-slate-400 hover:text-red-600 ml-1">Clear all</button>
            )}
            {showBalance && (
              <button type="button" onClick={refreshBalances} disabled={refreshing} className="text-xs font-semibold text-indigo-600 hover:underline ml-1 disabled:opacity-50">
                {refreshing ? "Refreshing…" : "Refresh balances"}
              </button>
            )}
          </div>
          {empty.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
              <p className="font-bold">{empty.length === 1 ? "1 student has" : `${empty.length} students have`} no live sessions left</p>
              <p className="text-xs text-red-800 mt-0.5">They can still be added. They see the session in their upcoming sessions with a lock — no meeting link, no files, and they can't join — until they buy a live package (or you give them sessions). If you mark them present yourself, nothing is taken and it counts as unpaid. To give them a free session, open their page, use "Give free sessions", then press "Refresh balances".</p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {empty.map((s) => (
                  <a key={s.id} href={`/admin/users/packages/${s.id}`} target="_blank" rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-red-200 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-100">
                    Give free sessions · {s.name} ↗
                  </a>
                ))}
              </div>
            </div>
          )}
          </>
        );
      })()}

      {/* Search */}
      <div className="relative">
        <input
          type="text"
          placeholder="Search student..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
        />

        <svg
          className="absolute left-3 top-3.5 w-5 h-5 text-slate-400"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 21l-4.35-4.35m1.85-5.65a7.5 7.5 0 11-15 0 7.5 7.5 0 0115 0z"
          />
        </svg>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="p-4 w-16 text-center">
                <input
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={togglePage}
                  disabled={loading || pageIds.length === 0}
                  title="Select all on this page"
                  className="w-4 h-4 accent-one cursor-pointer"
                />
              </th>
              <th className="p-4 text-left">Name</th>
              <th className="p-4 text-left">Nickname</th>
              <th className="p-4 text-left">Email</th>
              {showBalance && <th className="p-4 text-center">Live sessions left</th>}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={showBalance ? 5 : 4} className="p-6 text-center text-slate-400">
                  Loading students...
                </td>
              </tr>
            ) : students.length === 0 ? (
              <tr>
                <td colSpan={showBalance ? 5 : 4} className="p-6 text-center text-slate-400">
                  {q ? `No students match "${q}"` : "No students found"}
                </td>
              </tr>
            ) : (
              students.map((s) => (
                <tr
                  key={s.value}
                  onClick={() => toggleSelect(s.value)}
                  className={`cursor-pointer transition hover:bg-slate-50 ${isChecked(s.value) ? "bg-indigo-50" : ""
                    }`}
                >
                  <td className="p-4 text-center">
                    <input
                      type="checkbox"
                      checked={isChecked(s.value)}
                      onChange={() => toggleSelect(s.value)}
                      onClick={(e) => e.stopPropagation()}
                      className="w-4 h-4 accent-one cursor-pointer"
                    />
                  </td>

                  <td className="p-4 font-medium text-slate-700">
                    {String(s.label || "").trim()}
                  </td>

                  <td className="p-4 text-slate-500">{s.nickname}</td>

                  <td className="p-4 text-slate-500">{s.email}</td>

                  {showBalance && (
                    <td className="p-4 text-center">{typeof s.liveBalance === "number" ? <BalanceBadge n={s.liveBalance} /> : <span className="text-slate-300">—</span>}</td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between items-center pt-2">
        <span className="text-xs text-slate-400">
          {total > 0
            ? `Showing ${from}–${to} of ${total} students`
            : "0 students"}
        </span>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={!canPrev}
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            className="px-4 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            ← Previous
          </button>

          <span className="text-sm text-slate-500">
            Page <span className="font-medium text-slate-700">{page}</span> of{" "}
            <span className="font-medium text-slate-700">{totalPages}</span>
          </span>

          <button
            type="button"
            disabled={!canNext}
            onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
            className="px-4 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            Next →
          </button>
        </div>
      </div>

      {error && (
        <p className="text-sm text-red-500 font-medium">
          {typeof error === "object"
            ? error.message || JSON.stringify(error)
            : String(error)}
        </p>
      )}
    </div>
  );
};

export default SearchStudents;