"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, BellOff, ChevronLeft, ChevronRight, Download, Plus, Settings, Trash2, Upload, X } from "lucide-react";
import { keyOf, monthGrid, WEEKDAYS, weekdayName } from "./grid";
import { marksFor, type Mark } from "./holidays";
import { canChiYear, solarToLunar, type LunarDate } from "./lunar";
import {
  CATEGORIES,
  CATEGORY_META,
  doneChange,
  dueReminders,
  isDaily,
  isDone,
  loadCalendar,
  MAX_NOTE_LENGTH,
  mergeNotes,
  newId,
  notesOn,
  parseCalendar,
  saveCalendar,
  STORAGE_KEY,
  withoutFired,
  type CalendarData,
  type Category,
  type Note,
} from "./notes";
import { THEMES, TOPIC_IDS, TOPICS, themesOf, themeVars, type ThemeId, type TopicId } from "./themes";
import styles from "./calendar.module.css";

type Variant = "hub" | "widget";

/** Cầu nối do app Electron (desktop/preload.cjs) đưa vào trang: đổi hình nền màn hình Windows */
type DesktopBridge = { setWallpaper: (path: string) => Promise<{ ok: boolean; error?: string }>; restoreWallpaper: () => Promise<{ ok: boolean; error?: string }> };
declare global {
  interface Window {
    calendarDesktop?: DesktopBridge;
  }
}
type Alert = { id: string; title: string; text: string; category: Category };

const MAX_NOTES_PER_CELL = 2;
const MARK_CLASS: Record<Mark["kind"], string> = { holiday: styles.kindHoliday, lunar: styles.kindLunar, memo: styles.kindMemo };
const CAT_CLASS: Record<Category, string> = { important: styles.catImportant, work: styles.catWork, normal: styles.catNormal, personal: styles.catPersonal, daily: styles.catDaily };

const pad = (n: number) => String(n).padStart(2, "0");

function showSystemNotification(title: string, body: string, tag: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    new Notification(title, { body, tag });
  } catch {
    /* một số trình duyệt (Android) chỉ cho phép qua service worker — vẫn còn banner trong trang */
  }
}

function initialView() {
  const t = new Date();
  return { y: t.getFullYear(), m: t.getMonth() + 1 };
}

/** Chỉ render ở trình duyệt (CalendarLoader dùng ssr:false): ngày giờ và localStorage không có trên máy chủ. */
export function CalendarView({ variant }: { variant: Variant }) {
  const [now, setNow] = useState(() => new Date());
  const [data, setData] = useState<CalendarData>(() => loadCalendar());
  const [view, setView] = useState(initialView);
  const [selected, setSelected] = useState(() => keyOf(new Date()));
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(() => (typeof Notification === "undefined" ? "unsupported" : Notification.permission));
  const [showSettings, setShowSettings] = useState(false);
  const [draft, setDraft] = useState<{ text: string; time: string; notify: boolean; category: Category }>({ text: "", time: "", notify: true, category: "normal" });
  const [message, setMessage] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const dataRef = useRef(data);

  useEffect(() => {
    dataRef.current = data;
    saveCalendar(data);
  }, [data]);

  // mở cài đặt thì tải sẵn ảnh nền các theme để đổi theme là đổi hình ngay, không chờ tải
  useEffect(() => {
    if (!showSettings) return;
    for (const t of themesOf(THEMES[dataRef.current.theme].topic)) new Image().src = t.wallpaper;
  }, [showSettings]);

  // mỗi 15 giây: cập nhật "hôm nay" và nhắc những ghi chú đã đến giờ (thông báo hệ thống nếu được phép + banner trong trang)
  useEffect(() => {
    const check = () => {
      const t = new Date();
      setNow(t);
      const current = dataRef.current;
      const due = dueReminders(current.notes, current.fired, t);
      if (!due.length) return;
      const fired = { ...current.fired, ...Object.fromEntries(due.map((r) => [r.key, true as const])) };
      dataRef.current = { ...current, fired };
      const titleOf = (n: Note) => `${CATEGORY_META[n.category].label}${n.time ? ` · ${n.time}` : ""}`;
      for (const r of due) showSystemNotification(`Nhắc lịch · ${titleOf(r.note)}`, r.note.text, r.key);
      setAlerts((prev) => [...prev, ...due.map((r) => ({ id: r.key, title: titleOf(r.note), text: r.note.text, category: r.note.category }))]);
      setData((d) => ({ ...d, fired: { ...d.fired, ...fired } }));
    };
    const first = setTimeout(check, 1000);
    const tick = setInterval(check, 15_000);
    // hub mở ở nhiều tab: ghi chú sửa ở tab khác hiện ngay ở đây
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setData(parseCalendar(e.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => {
      clearTimeout(first);
      clearInterval(tick);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const cells = useMemo(() => {
    const grid = monthGrid(view.y, view.m);
    const lunars: LunarDate[] = grid.map((c) => solarToLunar(c.d, c.m, c.y));
    const last = grid[grid.length - 1];
    const after = new Date(last.y, last.m - 1, last.d + 1);
    lunars.push(solarToLunar(after.getDate(), after.getMonth() + 1, after.getFullYear()));
    return grid.map((c, i) => ({ ...c, lunar: lunars[i], marks: marksFor(c.m, c.d, lunars[i], lunars[i + 1]) as Mark[] }));
  }, [view]);

  const todayKey = keyOf(now);
  const todayLunar = solarToLunar(now.getDate(), now.getMonth() + 1, now.getFullYear());
  const centerLunar = solarToLunar(15, view.m, view.y);
  const [sy, sm, sd] = selected.split("-").map(Number);
  const selLunar = solarToLunar(sd, sm, sy);
  const selCell = cells.find((c) => c.key === selected);
  const dayNotes = notesOn(data.notes, selected);
  const pending = dayNotes.filter((n) => !isDone(n, selected)).length;

  const go = (delta: number) => setView((v) => ({ y: v.y + Math.floor((v.m - 1 + delta) / 12), m: (((v.m - 1 + delta) % 12) + 12) % 12 + 1 }));
  const goToday = () => {
    setView({ y: now.getFullYear(), m: now.getMonth() + 1 });
    setSelected(todayKey);
  };

  const addNote = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.text.trim();
    if (!text) return;
    const note: Note = { id: newId(), date: selected, text: text.slice(0, MAX_NOTE_LENGTH), time: draft.time || null, notify: draft.notify, done: false, category: draft.category, doneOn: [] };
    setData({ ...data, notes: [...data.notes, note] });
    setDraft({ ...draft, text: "", time: "" });
    if (draft.notify && permission === "default") void askPermission();
  };

  /** resetsReminder: sửa giờ / bật lại nhắc / đổi loại → cho phép nhắc lại theo trạng thái mới */
  const patchNote = (id: string, patch: Partial<Note>, resetsReminder = true) => {
    setData({ ...data, notes: data.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)), fired: resetsReminder ? withoutFired(data.fired, id) : data.fired });
  };
  const removeNote = (id: string) => setData({ ...data, notes: data.notes.filter((n) => n.id !== id), fired: withoutFired(data.fired, id) });
  const nextCategory = (c: Category) => CATEGORIES[(CATEGORIES.indexOf(c) + 1) % CATEGORIES.length];

  async function askPermission() {
    if (typeof Notification === "undefined") return;
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === "granted") showSystemNotification("Đã bật thông báo", "Lịch sẽ nhắc bạn đúng giờ khi trang này còn mở.", "calendar-test");
  }

  const exportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lich-ghi-chu-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const importData = async (file: File | undefined) => {
    if (!file) return;
    try {
      const imported = parseCalendar(await file.text());
      if (!imported.notes.length) return setMessage("File không có ghi chú hợp lệ.");
      setData(mergeNotes(data, imported));
      setMessage(`Đã nhập ${imported.notes.length} ghi chú.`);
    } catch {
      setMessage("Không đọc được file.");
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const theme = THEMES[data.theme];
  const topic = TOPICS[theme.topic];
  const terminal = topic.ui === "terminal";
  const desktop = typeof window === "undefined" ? undefined : window.calendarDesktop;
  const L = terminal
    ? { today: "[hôm nay]", opacity: "--opacity", wallpaper: "--wallpaper", desktop: "--desktop-wallpaper", exportFile: "export.json", importFile: "import.json", add: "thêm", placeholder: "> nhập ghi chú cho ngày này…", empty: "// chưa có ghi chú cho ngày này", remind: "nhắc" }
    : { today: "Hôm nay", opacity: "Độ đậm nền", wallpaper: "Hình nền", desktop: "Đổi cả hình nền màn hình", exportFile: "Xuất file", importFile: "Nhập file", add: "Thêm", placeholder: "Thêm ghi chú cho ngày này…", empty: "Chưa có ghi chú cho ngày này", remind: "Nhắc" };

  /** Chọn theme: đổi màu + ảnh nền ngay; app desktop thì đổi luôn hình nền màn hình nếu đã bật */
  const chooseTheme = (id: ThemeId, desktopOn = data.desktopWallpaper) => {
    setData({ ...data, theme: id, desktopWallpaper: desktopOn });
    if (!desktopOn || !desktop) return;
    setMessage("Đang đổi hình nền màn hình…");
    desktop
      .setWallpaper(THEMES[id].wallpaper)
      .then((r) => setMessage(r.ok ? "Đã đổi hình nền màn hình." : `Không đổi được hình nền màn hình: ${r.error ?? "lỗi không rõ"}`))
      .catch(() => setMessage("Không đổi được hình nền màn hình."));
  };
  const chooseTopic = (id: TopicId) => {
    if (id !== theme.topic) chooseTheme(themesOf(id)[0].id);
  };
  const toggleDesktopWallpaper = (on: boolean) => {
    if (on) return chooseTheme(data.theme, true);
    setData({ ...data, desktopWallpaper: false });
    void desktop?.restoreWallpaper().then((r) => setMessage(r.ok ? "Đã khôi phục hình nền cũ." : `Không khôi phục được: ${r.error ?? "lỗi không rõ"}`));
  };
  const rootStyle = { "--op": String(data.opacity), ...themeVars(theme, data.wallpaper) } as React.CSSProperties;

  return (
    <div className={`${styles.root} ${variant === "widget" ? styles.widget : styles.hub} ${data.wallpaper ? styles.wall : ""} ${terminal ? "" : styles.clean}`} style={rootStyle}>
      <header className={styles.header}>
        <div className={styles.title}>
          {terminal ? (
            <div className={styles.prompt}>
              <span className={styles.user}>root@calendar</span>
              <span className={styles.sep}>:</span>
              <span className={styles.path}>~</span>
              <span className={styles.sep}>$</span> cal <b>{pad(view.m)}/{view.y}</b>
              <span className={styles.cursor} aria-hidden="true" />
            </div>
          ) : (
            <div className={styles.prompt}>
              Tháng <b>{pad(view.m)}/{view.y}</b>
            </div>
          )}
          <span className={styles.sub}>
            năm {canChiYear(centerLunar.year)} · hôm nay {weekdayName(now.getFullYear(), now.getMonth() + 1, now.getDate())} {pad(now.getDate())}/{pad(now.getMonth() + 1)} · âm {todayLunar.day}/{todayLunar.month} · {pad(now.getHours())}:{pad(now.getMinutes())}
          </span>
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.iconBtn} onClick={() => go(-1)} aria-label="Tháng trước">
            <ChevronLeft size={16} />
          </button>
          <button type="button" className={styles.todayBtn} onClick={goToday}>
            {L.today}
          </button>
          <button type="button" className={styles.iconBtn} onClick={() => go(1)} aria-label="Tháng sau">
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            className={`${styles.iconBtn} ${permission === "granted" ? styles.on : ""}`}
            onClick={() => void askPermission()}
            disabled={permission === "granted" || permission === "unsupported"}
            aria-label={permission === "granted" ? "Thông báo đã bật" : "Bật thông báo"}
            title={permission === "granted" ? "Thông báo đã bật" : permission === "denied" ? "Thông báo đang bị chặn — mở cài đặt trình duyệt để cho phép" : permission === "unsupported" ? "Trình duyệt không hỗ trợ thông báo" : "Bật thông báo nhắc việc"}
          >
            {permission === "granted" ? <Bell size={15} /> : <BellOff size={15} />}
          </button>
          <button type="button" className={`${styles.iconBtn} ${showSettings ? styles.on : ""}`} onClick={() => setShowSettings((v) => !v)} aria-label="Cài đặt" aria-expanded={showSettings}>
            <Settings size={15} />
          </button>
        </div>
      </header>

      {showSettings && (
        <div className={styles.settings}>
          <div className={styles.themes} role="radiogroup" aria-label="Chủ đề">
            {TOPIC_IDS.map((id) => (
              <button key={id} type="button" role="radio" aria-checked={theme.topic === id} title={TOPICS[id].hint} className={`${styles.themeBtn} ${styles.topicBtn} ${theme.topic === id ? styles.themeOn : ""}`} onClick={() => chooseTopic(id)}>
                {TOPICS[id].name}
              </button>
            ))}
          </div>
          <div className={styles.themes} role="radiogroup" aria-label="Theme">
            {themesOf(theme.topic).map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={data.theme === t.id} title={t.hint} className={`${styles.themeBtn} ${data.theme === t.id ? styles.themeOn : ""}`} onClick={() => chooseTheme(t.id)}>
                <span className={styles.swatch} style={{ background: `linear-gradient(135deg, ${t.bg} 0%, ${t.primary} 55%, ${t.secondary} 100%)` }} />
                {t.name}
              </button>
            ))}
          </div>
          <label className={styles.check}>
            <input type="checkbox" checked={data.wallpaper} onChange={(e) => setData({ ...data, wallpaper: e.target.checked })} />
            {L.wallpaper}
            {variant === "widget" ? " (tắt = nền trong suốt)" : ""}
          </label>
          {desktop && (
            <label className={styles.check} title="Đổi theme là đổi luôn hình nền màn hình Windows. Bỏ chọn để khôi phục hình nền cũ.">
              <input type="checkbox" checked={data.desktopWallpaper} onChange={(e) => toggleDesktopWallpaper(e.target.checked)} />
              {L.desktop}
            </label>
          )}
          <label>
            {L.opacity}
            <input type="range" min={10} max={100} value={Math.round(data.opacity * 100)} onChange={(e) => setData({ ...data, opacity: Number(e.target.value) / 100 })} />
          </label>
          <button type="button" onClick={exportData}>
            <Download size={13} /> {L.exportFile}
          </button>
          <button type="button" onClick={() => fileRef.current?.click()}>
            <Upload size={13} /> {L.importFile}
          </button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => void importData(e.target.files?.[0])} />
          {message && <span role="status">{message}</span>}
        </div>
      )}

      {alerts.length > 0 && (
        <div className={styles.alerts} role="alert">
          {alerts.map((a) => (
            <div key={a.id} className={`${styles.alert} ${CAT_CLASS[a.category]}`}>
              <Bell size={14} />
              <span>
                <b>[{a.title}]</b> {a.text}
              </span>
              <button type="button" onClick={() => setAlerts((list) => list.filter((x) => x.id !== a.id))} aria-label="Đóng nhắc">
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className={styles.weekdays}>
        {WEEKDAYS.map((w, i) => (
          <span key={w} className={i === 6 ? styles.sun : undefined}>
            {w}
          </span>
        ))}
      </div>
      <div className={styles.grid}>
        {cells.map((c) => {
          const list = notesOn(data.notes, c.key);
          const oneOff = list.filter((n) => !isDaily(n));
          const dailyCount = list.length - oneOff.length;
          const holiday = c.marks.some((m) => m.kind === "holiday");
          const cls = [styles.cell, !c.inMonth && styles.out, c.key === todayKey && styles.today, c.key === selected && styles.sel].filter(Boolean).join(" ");
          return (
            <button key={c.key} type="button" className={cls} onClick={() => setSelected(c.key)} aria-label={`${c.d}/${c.m}/${c.y}`} aria-pressed={c.key === selected}>
              <span className={styles.dayTop}>
                <span className={`${styles.solar} ${c.dow === 6 || holiday ? styles.red : ""}`}>{pad(c.d)}</span>
                <span className={`${styles.lunar} ${c.lunar.day === 1 ? styles.lunarFirst : ""}`}>{c.lunar.day === 1 ? `${c.lunar.day}/${c.lunar.month}${c.lunar.leap ? "n" : ""}` : c.lunar.day}</span>
              </span>
              {c.marks.map((m) => (
                <span key={m.label} className={`${styles.mark} ${MARK_CLASS[m.kind]}`}>
                  {m.label}
                </span>
              ))}
              {oneOff.slice(0, MAX_NOTES_PER_CELL).map((n) => (
                <span key={n.id} className={`${styles.note} ${CAT_CLASS[n.category]} ${isDone(n, c.key) ? styles.noteDone : ""}`}>
                  <b>{CATEGORY_META[n.category].icon}</b>
                  {n.time && <i>{n.time}</i>}
                  {n.text}
                </span>
              ))}
              {oneOff.length > MAX_NOTES_PER_CELL && <span className={styles.more}>+{oneOff.length - MAX_NOTES_PER_CELL} nữa</span>}
              {dailyCount > 0 && (
                <span className={`${styles.note} ${styles.catDaily}`} title={`${dailyCount} việc hằng ngày`}>
                  <b>~</b>×{dailyCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <section className={styles.panel} aria-label="Ghi chú trong ngày">
        <div className={styles.panelHead}>
          <strong>
            {terminal ? (
              <>
                <span className={styles.sep}>$</span> cat {selected}.md
              </>
            ) : (
              `Ngày ${selected.split("-").reverse().join("/")}`
            )}
          </strong>
          <span>
            {weekdayName(sy, sm, sd)} · âm {selLunar.day}/{selLunar.month}
            {selLunar.leap ? " nhuận" : ""} · {canChiYear(selLunar.year)}
            {selCell?.marks.length ? ` · ${selCell.marks.map((m) => m.label).join(", ")}` : ""} · còn {pending}/{dayNotes.length} việc
          </span>
        </div>
        <ul className={styles.noteList}>
          {dayNotes.length === 0 && <li className={styles.empty}>{L.empty}</li>}
          {dayNotes.map((n) => {
            const done = isDone(n, selected);
            return (
              <li key={n.id} className={`${CAT_CLASS[n.category]} ${done ? styles.noteDone : ""}`}>
                <input type="checkbox" checked={done} onChange={(e) => patchNote(n.id, doneChange(n, selected, e.target.checked), !isDaily(n))} aria-label="Đã xong" />
                <button type="button" className={styles.chip} onClick={() => patchNote(n.id, { category: nextCategory(n.category) })} title={`${CATEGORY_META[n.category].label} — bấm để đổi loại`}>
                  {CATEGORY_META[n.category].icon} {CATEGORY_META[n.category].label}
                </button>
                <input type="time" value={n.time ?? ""} onChange={(e) => patchNote(n.id, { time: e.target.value || null })} aria-label="Giờ nhắc" className={styles.timeInput} />
                <span className={styles.noteText}>{n.text}</span>
                <button type="button" className={`${styles.iconBtn} ${n.notify ? styles.on : ""}`} onClick={() => patchNote(n.id, { notify: !n.notify })} aria-label={n.notify ? "Tắt nhắc" : "Bật nhắc"} title={n.notify ? "Đang nhắc — bấm để tắt" : "Không nhắc — bấm để bật"}>
                  {n.notify ? <Bell size={14} /> : <BellOff size={14} />}
                </button>
                <button type="button" className={styles.iconBtn} onClick={() => removeNote(n.id)} aria-label="Xoá ghi chú">
                  <Trash2 size={14} />
                </button>
              </li>
            );
          })}
        </ul>
        <form className={styles.form} onSubmit={addNote}>
          <div className={styles.cats} role="radiogroup" aria-label="Loại ghi chú">
            {CATEGORIES.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={draft.category === c} className={`${styles.catBtn} ${CAT_CLASS[c]} ${draft.category === c ? styles.catActive : ""}`} onClick={() => setDraft({ ...draft, category: c })} title={CATEGORY_META[c].hint}>
                {CATEGORY_META[c].icon} {CATEGORY_META[c].label}
              </button>
            ))}
          </div>
          <input value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder={L.placeholder} maxLength={MAX_NOTE_LENGTH} aria-label="Nội dung ghi chú" />
          <input type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} aria-label="Giờ nhắc (tuỳ chọn)" className={styles.timeInput} />
          <label className={styles.check} title="Nhắc bằng thông báo khi đến giờ (không đặt giờ thì nhắc lúc 08:00)">
            <input type="checkbox" checked={draft.notify} onChange={(e) => setDraft({ ...draft, notify: e.target.checked })} />
            {L.remind}
          </label>
          <button type="submit" className={styles.addBtn} disabled={!draft.text.trim()}>
            <Plus size={15} /> {L.add}
          </button>
        </form>
      </section>
    </div>
  );
}
