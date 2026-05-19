import { useState, useEffect, useCallback, useRef } from "react";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

// ── Config ────────────────────────────────────────────────────────────────────
// Sau khi deploy Vercel, thay URL này
const DEFAULT_PROXY = "https://your-hevy-proxy.vercel.app";

// ── Fetch qua proxy ───────────────────────────────────────────────────────────
async function fetchHevy(proxyUrl, path, params = {}) {
  const query = new URLSearchParams(params).toString();
  const url = `${proxyUrl}/api/hevy?path=${encodeURIComponent(path)}&query=${encodeURIComponent(query)}`;
  const res = await fetch(url);
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Proxy error ${res.status}: ${txt.slice(0, 200)}`);
  }
  return res.json();
}

async function fetchAllWorkouts(proxyUrl, onProgress) {
  let page = 1;
  let all = [];
  while (true) {
    onProgress(`Đang tải trang ${page}...`);
    const data = await fetchHevy(proxyUrl, "/workouts", { page, pageSize: 10 });
    const items = data.workouts || [];
    all = all.concat(items);
    if (items.length < 10 || page >= 50) break;
    page++;
  }
  return all.sort((a, b) => new Date(b.start_time) - new Date(a.start_time));
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function workoutVolume(w) {
  return (w.exercises || []).reduce((s, ex) =>
    s + (ex.sets || []).filter(s => s.type !== "warmup")
      .reduce((a, set) => a + (set.weight_kg || 0) * (set.reps || 0), 0), 0);
}
function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "2-digit" });
}
function fmtDur(s, e) {
  const m = Math.round((new Date(e) - new Date(s)) / 60000);
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}p`;
}
function shortName(n) {
  return (n || "").replace(/ \((Machine|Barbell|Dumbbell|Cable|Smith Machine|EZ Bar)\)/g, "").trim();
}
function isoWeek(iso) {
  const d = new Date(iso);
  const jan1 = new Date(d.getFullYear(), 0, 1);
  const wk = Math.ceil(((d - jan1) / 86400000 + jan1.getDay() + 1) / 7);
  return `${d.getFullYear()}-W${String(wk).padStart(2, "0")}`;
}

// ── Theme ─────────────────────────────────────────────────────────────────────
const C = {
  bg: "#07090f", surface: "rgba(255,255,255,0.04)", border: "rgba(255,255,255,0.08)",
  accent: "#e8ff47", accentDim: "rgba(232,255,71,0.1)",
  text: "#eef0f4", muted: "#4a5568", sub: "#8896a8",
};
const Card = ({ children, style = {} }) => (
  <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: 20, ...style }}>{children}</div>
);
const Label = ({ children }) => (
  <div style={{ fontSize: 10, letterSpacing: 3, color: C.accent, textTransform: "uppercase", marginBottom: 12, fontWeight: 700 }}>{children}</div>
);
function StatBox({ label, value, unit }) {
  return (
    <div style={{ flex: 1, minWidth: 90, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
      <div style={{ fontSize: 10, letterSpacing: 2, color: C.sub, textTransform: "uppercase", marginBottom: 6 }}>{label}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
        <span style={{ fontSize: 24, fontWeight: 900, color: C.text, fontFamily: "monospace" }}>{value}</span>
        {unit && <span style={{ fontSize: 12, color: C.muted }}>{unit}</span>}
      </div>
    </div>
  );
}
const TT = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div style={{ background: "#0f1219", border: `1px solid ${C.accent}44`, borderRadius: 8, padding: "8px 14px", fontSize: 12 }}>
      {d.date && <div style={{ color: C.sub, marginBottom: 2 }}>{d.date}</div>}
      <div style={{ color: C.accent, fontWeight: 700 }}>{payload[0].value?.toLocaleString()}</div>
    </div>
  );
};

// ── Setup Screen ──────────────────────────────────────────────────────────────
function SetupScreen({ onSave }) {
  const [url, setUrl] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const test = async () => {
    if (!url.trim()) return;
    setTesting(true);
    setTestResult(null);
    try {
      const data = await fetchHevy(url.trim().replace(/\/$/, ""), "/workouts", { page: 1, pageSize: 1 });
      if (data.workouts) {
        setTestResult({ ok: true, msg: `✅ Kết nối thành công! Tìm thấy workouts.` });
      } else {
        setTestResult({ ok: false, msg: "⚠️ Kết nối được nhưng response lạ: " + JSON.stringify(data).slice(0, 100) });
      }
    } catch (e) {
      setTestResult({ ok: false, msg: "❌ " + e.message });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: C.bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", fontFamily: "'DM Sans', sans-serif", padding: 24 }}>
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <div style={{ fontSize: 44, marginBottom: 10 }}>🔗</div>
        <div style={{ fontSize: 24, fontWeight: 900, color: C.text, letterSpacing: -0.5 }}>Kết nối Proxy</div>
        <div style={{ fontSize: 14, color: C.sub, marginTop: 6 }}>Nhập URL proxy Vercel của bạn</div>
      </div>

      <div style={{ width: "100%", maxWidth: 400 }}>
        <input
          value={url}
          onChange={e => setUrl(e.target.value)}
          placeholder="https://hevy-proxy-xxxx.vercel.app"
          style={{
            width: "100%", background: C.surface, border: `1px solid ${C.border}`,
            borderRadius: 10, padding: "12px 16px", color: C.text, fontSize: 14,
            marginBottom: 10, boxSizing: "border-box", outline: "none",
          }}
        />
        <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
          <button onClick={test} disabled={testing || !url.trim()} style={{
            flex: 1, background: C.surface, color: C.sub, border: `1px solid ${C.border}`,
            borderRadius: 8, padding: "10px", cursor: "pointer", fontWeight: 700, fontSize: 13,
          }}>{testing ? "Testing..." : "Test kết nối"}</button>
          <button onClick={() => onSave(url.trim().replace(/\/$/, ""))} disabled={!url.trim()} style={{
            flex: 1, background: C.accent, color: C.bg, border: "none",
            borderRadius: 8, padding: "10px", cursor: "pointer", fontWeight: 800, fontSize: 13,
          }}>Lưu & Load</button>
        </div>
        {testResult && (
          <div style={{ background: C.surface, border: `1px solid ${testResult.ok ? C.accent + "44" : "#f8717144"}`, borderRadius: 10, padding: "12px 16px", fontSize: 13, color: testResult.ok ? C.accent : "#f87171" }}>
            {testResult.msg}
          </div>
        )}
      </div>

      <Card style={{ marginTop: 28, maxWidth: 400, width: "100%" }}>
        <Label>Chưa có proxy? Deploy theo 3 bước</Label>
        {[
          ["1", "Upload folder hevy-proxy lên GitHub"],
          ["2", "Import vào vercel.com → Deploy"],
          ["3", "Thêm env HEVY_API_KEY → Redeploy"],
        ].map(([n, s]) => (
          <div key={n} style={{ display: "flex", gap: 10, marginBottom: 10, alignItems: "flex-start" }}>
            <div style={{ background: C.accentDim, color: C.accent, borderRadius: "50%", width: 22, height: 22, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800, flexShrink: 0 }}>{n}</div>
            <div style={{ fontSize: 13, color: C.sub, paddingTop: 2 }}>{s}</div>
          </div>
        ))}
      </Card>
    </div>
  );
}

// ── Overview ──────────────────────────────────────────────────────────────────
function Overview({ workouts }) {
  const totalVol = workouts.reduce((s, w) => s + workoutVolume(w), 0);
  const avgDurMin = workouts.length
    ? Math.round(workouts.reduce((s, w) => s + (new Date(w.end_time) - new Date(w.start_time)) / 60000, 0) / workouts.length) : 0;

  const weekMap = {};
  workouts.forEach(w => { const k = isoWeek(w.start_time); weekMap[k] = (weekMap[k] || 0) + workoutVolume(w); });
  const weekData = Object.entries(weekMap).sort(([a], [b]) => a.localeCompare(b)).slice(-16)
    .map(([k, v]) => ({ week: k.replace(/\d{4}-/, ""), vol: Math.round(v) }));

  const days = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  const dayCount = [0, 0, 0, 0, 0, 0, 0];
  workouts.forEach(w => dayCount[new Date(w.start_time).getDay()]++);
  const dayData = days.map((d, i) => ({ day: d, count: dayCount[i] }));

  const exMap = {};
  workouts.forEach(w => (w.exercises || []).forEach(e => { exMap[e.title] = (exMap[e.title] || 0) + 1; }));
  const topEx = Object.entries(exMap).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const maxC = topEx[0]?.[1] || 1;

  const trendData = [...workouts].reverse().slice(-20).map((w, i) => ({
    i: i + 1, vol: Math.round(workoutVolume(w)), date: fmtDate(w.start_time),
  }));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <StatBox label="Sessions" value={workouts.length} />
        <StatBox label="Volume" value={(totalVol / 1000).toFixed(1)} unit="tấn" />
        <StatBox label="TB Duration" value={`${Math.floor(avgDurMin / 60)}h${String(avgDurMin % 60).padStart(2, "0")}`} />
        <StatBox label="TB/Session" value={Math.round(totalVol / (workouts.length || 1)).toLocaleString()} unit="kg" />
      </div>
      <Card>
        <Label>Volume theo tuần (kg)</Label>
        <ResponsiveContainer width="100%" height={150}>
          <BarChart data={weekData} barSize={12}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
            <XAxis dataKey="week" tick={{ fill: C.muted, fontSize: 9 }} axisLine={false} tickLine={false} />
            <YAxis hide />
            <Tooltip content={<TT />} />
            <Bar dataKey="vol" fill={C.accent} radius={[4, 4, 0, 0]} opacity={0.85} />
          </BarChart>
        </ResponsiveContainer>
      </Card>
      <Card>
        <Label>Trend volume / buổi (20 gần nhất)</Label>
        <ResponsiveContainer width="100%" height={130}>
          <LineChart data={trendData}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
            <XAxis dataKey="i" hide /><YAxis hide />
            <Tooltip content={<TT />} />
            <Line type="monotone" dataKey="vol" stroke={C.accent} strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </Card>
      <Card>
        <Label>Buổi tập theo ngày trong tuần</Label>
        <ResponsiveContainer width="100%" height={110}>
          <BarChart data={dayData} barSize={18}>
            <XAxis dataKey="day" tick={{ fill: C.sub, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis hide />
            <Tooltip content={<TT />} />
            <Bar dataKey="count" fill="#38bdf8" radius={[4, 4, 0, 0]} opacity={0.8} />
          </BarChart>
        </ResponsiveContainer>
      </Card>
      <Card>
        <Label>Top bài tập (tần suất)</Label>
        {topEx.map(([name, count], i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
            <div style={{ fontSize: 11, color: C.muted, width: 16, textAlign: "right" }}>{i + 1}</div>
            <div style={{ flex: 1, fontSize: 13, color: C.sub }}>{shortName(name)}</div>
            <div style={{ width: 70, background: "rgba(255,255,255,0.05)", borderRadius: 4, height: 5 }}>
              <div style={{ width: `${(count / maxC) * 100}%`, background: C.accent, borderRadius: 4, height: 5 }} />
            </div>
            <div style={{ fontSize: 12, color: C.accent, fontWeight: 700, width: 24, textAlign: "right" }}>{count}</div>
          </div>
        ))}
      </Card>
    </div>
  );
}

// ── Workouts ──────────────────────────────────────────────────────────────────
function WorkoutList({ workouts }) {
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const filtered = workouts.filter(w => (w.name || "").toLowerCase().includes(search.toLowerCase()));

  if (selected) {
    const vol = workoutVolume(selected);
    const totalSets = (selected.exercises || []).reduce((s, e) => s + (e.sets || []).filter(x => x.type !== "warmup").length, 0);
    return (
      <div>
        <button onClick={() => setSelected(null)} style={{ background: "transparent", color: C.accent, border: `1px solid ${C.accent}44`, borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontSize: 13, fontWeight: 700, marginBottom: 16 }}>← Back</button>
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 19, fontWeight: 900, color: C.text }}>{selected.name}</div>
          <div style={{ fontSize: 13, color: C.muted, marginTop: 4, display: "flex", gap: 12, flexWrap: "wrap" }}>
            <span>{fmtDate(selected.start_time)}</span>
            <span>{fmtDur(selected.start_time, selected.end_time)}</span>
            <span style={{ color: C.accent }}>{vol.toLocaleString()} kg</span>
            <span>{totalSets} sets</span>
          </div>
        </div>
        {(selected.exercises || []).map((ex, i) => {
          const workSets = (ex.sets || []).filter(s => s.type !== "warmup");
          if (!workSets.length) return null;
          const maxW = Math.max(...workSets.map(s => s.weight_kg || 0));
          const exVol = workSets.reduce((s, x) => s + (x.weight_kg || 0) * (x.reps || 0), 0);
          return (
            <Card key={i} style={{ marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{shortName(ex.title)}</div>
                <div style={{ fontSize: 12, color: C.accent }}>{exVol.toLocaleString()} kg</div>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {workSets.map((s, j) => {
                  const isPR = s.weight_kg > 0 && s.weight_kg === maxW;
                  return (
                    <div key={j} style={{ background: isPR ? C.accentDim : "rgba(255,255,255,0.04)", border: `1px solid ${isPR ? C.accent + "55" : C.border}`, borderRadius: 6, padding: "5px 10px", fontSize: 12, color: C.sub }}>
                      {s.weight_kg > 0 && <span style={{ color: isPR ? C.accent : C.text, fontWeight: 700 }}>{s.weight_kg}kg × </span>}
                      {s.reps}
                      {s.type === "dropset" && <span style={{ color: "#f97316", fontSize: 10, marginLeft: 3 }}>D</span>}
                      {s.rpe && <span style={{ color: C.muted, fontSize: 10 }}> @{s.rpe}</span>}
                    </div>
                  );
                })}
              </div>
            </Card>
          );
        })}
      </div>
    );
  }

  return (
    <div>
      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Tìm theo tên buổi..."
        style={{ width: "100%", background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 14px", color: C.text, fontSize: 14, marginBottom: 14, boxSizing: "border-box", outline: "none" }} />
      {filtered.slice(0, 40).map((w, i) => {
        const vol = workoutVolume(w);
        const sets = (w.exercises || []).reduce((s, e) => s + (e.sets || []).filter(x => x.type !== "warmup").length, 0);
        return (
          <div key={i} onClick={() => setSelected(w)} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 18px", marginBottom: 8, cursor: "pointer" }}
            onMouseEnter={e => e.currentTarget.style.borderColor = C.accent + "55"}
            onMouseLeave={e => e.currentTarget.style.borderColor = C.border}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontWeight: 700, color: C.text, fontSize: 14 }}>{w.name}</div>
                <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>{fmtDate(w.start_time)} · {fmtDur(w.start_time, w.end_time)} · {sets} sets</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 14, color: C.accent, fontWeight: 800 }}>{vol.toLocaleString()}</div>
                <div style={{ fontSize: 10, color: C.muted }}>kg</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Progress ──────────────────────────────────────────────────────────────────
function Progress({ workouts }) {
  const exMap = {};
  workouts.forEach(w => {
    (w.exercises || []).forEach(ex => {
      if (!exMap[ex.title]) exMap[ex.title] = [];
      const ws = (ex.sets || []).filter(s => s.type !== "warmup");
      const maxW = ws.length ? Math.max(...ws.map(s => s.weight_kg || 0)) : 0;
      const vol = ws.reduce((s, x) => s + (x.weight_kg || 0) * (x.reps || 0), 0);
      if (maxW > 0 || vol > 0) exMap[ex.title].push({ date: new Date(w.start_time), maxW, vol });
    });
  });
  const exercises = Object.entries(exMap).filter(([, a]) => a.length >= 3).sort(([, a], [, b]) => b.length - a.length);
  const [picked, setPicked] = useState(exercises[0]?.[0] || "");
  const [metric, setMetric] = useState("maxW");
  const data = (exMap[picked] || []).sort((a, b) => a.date - b.date)
    .map((d, i) => ({ i: i + 1, val: metric === "maxW" ? d.maxW : Math.round(d.vol), date: d.date.toLocaleDateString("vi-VN") }));
  const pr = data.length ? Math.max(...data.map(d => d.val)) : 0;
  const last = data[data.length - 1]?.val || 0;
  const delta = last - (data[0]?.val || 0);

  return (
    <div>
      <select value={picked} onChange={e => setPicked(e.target.value)}
        style={{ width: "100%", background: "#0f1219", border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 14px", color: C.text, fontSize: 14, marginBottom: 10, outline: "none" }}>
        {exercises.map(([name]) => <option key={name} value={name}>{shortName(name)}</option>)}
      </select>
      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        {[["maxW", "Max Weight"], ["vol", "Volume"]].map(([k, label]) => (
          <button key={k} onClick={() => setMetric(k)} style={{ flex: 1, background: metric === k ? C.accent : C.surface, color: metric === k ? C.bg : C.sub, border: `1px solid ${metric === k ? C.accent : C.border}`, borderRadius: 8, padding: "8px", cursor: "pointer", fontWeight: 700, fontSize: 13 }}>{label}</button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        <StatBox label="PR" value={pr} unit={metric === "maxW" ? "kg" : ""} />
        <StatBox label="Last" value={last} unit={metric === "maxW" ? "kg" : ""} />
        <StatBox label="Change" value={`${delta >= 0 ? "+" : ""}${delta}`} unit={metric === "maxW" ? "kg" : ""} />
      </div>
      <Card>
        <Label>{metric === "maxW" ? "Max weight" : "Volume"} — {data.length} sessions</Label>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
            <XAxis dataKey="i" hide />
            <YAxis domain={["auto", "auto"]} tick={{ fill: C.muted, fontSize: 10 }} axisLine={false} tickLine={false} width={35} />
            <Tooltip content={<TT />} />
            <Line type="monotone" dataKey="val" stroke={C.accent} strokeWidth={2.5} dot={{ r: 3, fill: C.accent, strokeWidth: 0 }} activeDot={{ r: 5 }} />
          </LineChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function App() {
  const [proxyUrl, setProxyUrl] = useState("");
  const [workouts, setWorkouts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState("");
  const [error, setError] = useState(null);
  const [tab, setTab] = useState("overview");
  const [lastSync, setLastSync] = useState(null);

  const load = useCallback(async (url) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAllWorkouts(url, setLoadingMsg);
      setWorkouts(data);
      setLastSync(new Date());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSave = (url) => {
    setProxyUrl(url);
    load(url);
  };

  if (!proxyUrl) return <SetupScreen onSave={handleSave} />;

  const tabs = [{ id: "overview", label: "Overview" }, { id: "workouts", label: "Buổi tập" }, { id: "progress", label: "Progress" }];

  return (
    <div style={{ minHeight: "100vh", background: C.bg, fontFamily: "'DM Sans', sans-serif", color: C.sub }}>
      <div style={{ borderBottom: `1px solid ${C.border}`, padding: "14px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", position: "sticky", top: 0, background: C.bg, zIndex: 10 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 900, color: C.text, letterSpacing: -0.5 }}>HEVY LIVE</div>
          <div style={{ fontSize: 11, color: C.muted }}>
            {lastSync ? `Synced ${lastSync.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} · ${workouts.length} sessions` : "Đang tải..."}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => setProxyUrl("")} style={{ background: "transparent", color: C.muted, border: `1px solid ${C.border}`, borderRadius: 8, padding: "8px 12px", cursor: "pointer", fontSize: 12 }}>⚙️</button>
          <button onClick={() => load(proxyUrl)} disabled={loading} style={{ background: loading ? C.surface : C.accentDim, color: loading ? C.muted : C.accent, border: `1px solid ${loading ? C.border : C.accent + "44"}`, borderRadius: 8, padding: "8px 14px", cursor: loading ? "default" : "pointer", fontSize: 12, fontWeight: 700 }}>
            {loading ? loadingMsg.split("...")[0] + "..." : "↻ Sync"}
          </button>
        </div>
      </div>

      {!loading && !error && workouts.length > 0 && (
        <div style={{ display: "flex", gap: 4, padding: "12px 20px", borderBottom: `1px solid ${C.border}` }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{ background: tab === t.id ? C.accent : "transparent", color: tab === t.id ? C.bg : C.muted, border: `1px solid ${tab === t.id ? C.accent : C.border}`, borderRadius: 8, padding: "7px 14px", cursor: "pointer", fontSize: 13, fontWeight: 700 }}>{t.label}</button>
          ))}
        </div>
      )}

      <div style={{ padding: "20px 20px 48px" }}>
        {loading && (
          <div style={{ textAlign: "center", padding: "60px 20px" }}>
            <div style={{ fontSize: 36, marginBottom: 14 }}>💪</div>
            <div style={{ color: C.accent, fontSize: 14, letterSpacing: 2 }}>{loadingMsg || "Đang tải..."}</div>
          </div>
        )}
        {!loading && error && (
          <div style={{ textAlign: "center", padding: "48px 20px" }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>⚠️</div>
            <div style={{ color: "#f87171", fontSize: 15, marginBottom: 8 }}>Lỗi kết nối</div>
            <div style={{ color: C.muted, fontSize: 13, marginBottom: 20, maxWidth: 300, margin: "0 auto 20px" }}>{error}</div>
            <button onClick={() => load(proxyUrl)} style={{ background: C.accentDim, color: C.accent, border: `1px solid ${C.accent}44`, borderRadius: 8, padding: "10px 24px", cursor: "pointer", fontWeight: 700, marginRight: 8 }}>Thử lại</button>
            <button onClick={() => setProxyUrl("")} style={{ background: "transparent", color: C.muted, border: `1px solid ${C.border}`, borderRadius: 8, padding: "10px 24px", cursor: "pointer" }}>Đổi URL</button>
          </div>
        )}
        {!loading && !error && workouts.length > 0 && (
          <>
            {tab === "overview" && <Overview workouts={workouts} />}
            {tab === "workouts" && <WorkoutList workouts={workouts} />}
            {tab === "progress" && <Progress workouts={workouts} />}
          </>
        )}
      </div>
    </div>
  );
}
