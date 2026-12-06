"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  setDoc,
  doc,
  query,
  where,
  serverTimestamp,
  getDocs,
  limit,
} from "firebase/firestore";
import { signInAnonymously, onAuthStateChanged } from "firebase/auth";
import { db, auth } from "@/lib/firebase";
import {
  Plus,
  CheckCircle2,
  CalendarClock,
  Database,
  BellRing,
  Trash2,
  MapPin,
  FileText,
  X,
  Check,
  Lock,
  MessageSquare,
  Send,
  Sparkles,
  LogOut,
  UserCheck,
} from "lucide-react";

interface TaskItem {
  id: string;
  title: string;
  course: string;
  deadline: string;
  notes?: string;
  is_done: boolean;
}

interface ScheduleItem {
  id: string;
  day: string;
  course: string;
  start_time: string;
  end_time: string;
  room?: string;
  lecturer?: string;
}

interface MaterialGroup {
  filename: string;
  chunks: number;
}

interface AttendanceLog {
  id: string;
  date: string;
  schedule_id: string;
  course: string;
  room?: string;
  start_time?: string;
  status: "hadir" | "libur" | "pending" | "snoozed";
}

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

const DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const EXPECTED_PIN = process.env.NEXT_PUBLIC_DASHBOARD_PIN || "120826";

export default function AcaDashboard() {
  // Auth & PIN Gate State
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);

  // Dashboard Data State
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [materials, setMaterials] = useState<MaterialGroup[]>([]);
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLog[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>("Semua");
  const [selectedDay, setSelectedDay] = useState<string>("Senin");
  const [todayDayName, setTodayDayName] = useState<string>("Senin");
  const [todayStr, setTodayStr] = useState<string>("");
  const [nowMs, setNowMs] = useState<number>(0);
  const [clock, setClock] = useState<string>("");

  // Modal & Toast State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [course, setCourse] = useState("");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  // Quick-Chat Drawer State
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content:
        "Halo! Aku Aca. Mau tanya isi file PDF materi, cek ringkasan tugas, atau minta dibuatin soal latihan langsung dari sini?",
    },
  ]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const triggerToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    const savedUnlock = sessionStorage.getItem("aca_unlocked");
    if (savedUnlock === "true") {
      signInAnonymously(auth)
        .then(() => {
          setIsUnlocked(true);
          setAuthReady(true);
        })
        .catch(() => setAuthReady(true));
    } else {
      setAuthReady(true);
    }

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (user && sessionStorage.getItem("aca_unlocked") === "true") {
        setIsUnlocked(true);
      }
    });

    const now = new Date();
    const dayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const today = dayNames[now.getDay()];
    setTodayDayName(today);
    if (DAYS.includes(today)) setSelectedDay(today);

    setTodayStr(now.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }));
    setNowMs(now.getTime());

    const updateTime = () => {
      setClock(
        new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }) + " WIB"
      );
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => {
      clearInterval(timer);
      unsubAuth();
    };
  }, []);

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === EXPECTED_PIN) {
      try {
        await signInAnonymously(auth);
        sessionStorage.setItem("aca_unlocked", "true");
        setIsUnlocked(true);
        setPinError(false);
      } catch (err) {
        console.error("Anonymous auth error:", err);
        triggerToast("Gagal autentikasi Firebase. Pastikan Anonymous Auth aktif.");
      }
    } else {
      setPinError(true);
      setPinInput("");
    }
  };

  const handleLock = () => {
    sessionStorage.removeItem("aca_unlocked");
    setIsUnlocked(false);
    setPinInput("");
  };

  useEffect(() => {
    if (!isUnlocked) return;

    const qTasks = query(collection(db, "tasks"), where("is_done", "==", false));
    const unsubTasks = onSnapshot(qTasks, (snapshot) => {
      const list: TaskItem[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<TaskItem, "id">),
      }));
      list.sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
      setTasks(list);
    });

    const unsubSchedules = onSnapshot(collection(db, "schedules"), (snapshot) => {
      const list: ScheduleItem[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ScheduleItem, "id">),
      }));
      list.sort((a, b) => a.start_time.localeCompare(b.start_time));
      setSchedules(list);
    });

    const unsubMaterials = onSnapshot(collection(db, "materials"), (snapshot) => {
      const map: Record<string, number> = {};
      snapshot.docs.forEach((d) => {
        const fname = d.data().filename || "Dokumen.pdf";
        map[fname] = (map[fname] || 0) + 1;
      });
      const grouped = Object.entries(map)
        .map(([filename, chunks]) => ({ filename, chunks }))
        .sort((a, b) => a.filename.localeCompare(b.filename));
      setMaterials(grouped);
    });

    const unsubAbsen = onSnapshot(collection(db, "attendance_logs"), (snapshot) => {
      const list: AttendanceLog[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AttendanceLog, "id">),
      }));
      setAttendanceLogs(list);
    });

    return () => {
      unsubTasks();
      unsubSchedules();
      unsubMaterials();
      unsubAbsen();
    };
  }, [isUnlocked]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, isChatOpen]);

  // Map status presensi hari ini berdasarkan schedule_id
  const attendanceTodayMap = useMemo(() => {
    const map: Record<string, AttendanceLog["status"]> = {};
    if (!todayStr) return map;
    attendanceLogs
      .filter((l) => l.date === todayStr)
      .forEach((l) => {
        map[l.schedule_id] = l.status;
      });
    return map;
  }, [attendanceLogs, todayStr]);

  // Hitung rekap persentase kehadiran per mata kuliah
  const attendanceSummary = useMemo(() => {
    const stats: Record<string, { hadir: number; total: number }> = {};

    schedules.forEach((s) => {
      if (!stats[s.course]) {
        stats[s.course] = { hadir: 0, total: 0 };
      }
    });

    attendanceLogs.forEach((log) => {
      if (log.status === "libur") return;
      const cName = log.course || "Umum";
      if (!stats[cName]) {
        stats[cName] = { hadir: 0, total: 0 };
      }
      stats[cName].total += 1;
      if (log.status === "hadir") {
        stats[cName].hadir += 1;
      }
    });

    return Object.entries(stats)
      .map(([courseName, val]) => ({
        course: courseName,
        hadir: val.hadir,
        total: val.total,
        pct: val.total > 0 ? Math.round((val.hadir / val.total) * 100) : 100,
      }))
      .sort((a, b) => a.course.localeCompare(b.course));
  }, [schedules, attendanceLogs]);

  const isUrgent = (iso: string) => {
    if (!nowMs) return false;
    const diffHours = (new Date(iso).getTime() - nowMs) / 3600000;
    return diffHours > 0 && diffHours <= 24;
  };

  const urgentCount = useMemo(
    () => tasks.filter((t) => isUrgent(t.deadline)).length,
    [tasks, nowMs]
  );

  const coursesList = useMemo(
    () => ["Semua", ...Array.from(new Set(tasks.map((t) => t.course || "Umum")))],
    [tasks]
  );

  const filteredTasks = useMemo(
    () =>
      tasks.filter(
        (t) => selectedCourse === "Semua" || (t.course || "Umum") === selectedCourse
      ),
    [tasks, selectedCourse]
  );

  const daySchedules = useMemo(
    () => schedules.filter((s) => s.day === selectedDay),
    [schedules, selectedDay]
  );

  const formatDeadlineID = (iso: string) => {
    try {
      const d = new Date(iso);
      const days = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
      const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
      const hh = String(d.getHours()).padStart(2, "0");
      const mm = String(d.getMinutes()).padStart(2, "0");
      return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]} • ${hh}:${mm} WIB`;
    } catch {
      return iso;
    }
  };

  const handleMarkAttendance = async (cls: ScheduleItem, status: "hadir" | "libur") => {
    const activeDate =
      todayStr || new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
    const logId = `${activeDate}_${cls.id}`;
    await setDoc(
      doc(db, "attendance_logs", logId),
      {
        date: activeDate,
        schedule_id: cls.id,
        course: cls.course,
        room: cls.room || "-",
        start_time: cls.start_time,
        status,
        snooze_until: null,
        updated_at: new Date().toISOString(),
      },
      { merge: true }
    );
    triggerToast(
      status === "hadir"
        ? `Tercatat hadir: ${cls.course}`
        : `Ditandai libur/online: ${cls.course}`
    );
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !deadline) return;

    await addDoc(collection(db, "tasks"), {
      title: title.trim(),
      course: course.trim() || "Umum",
      deadline: `${deadline}:00+07:00`,
      notes: notes.trim() || "-",
      is_done: false,
      notified_24h: false,
      notified_3h: false,
      created_at: serverTimestamp(),
    });

    setTitle("");
    setCourse("");
    setDeadline("");
    setNotes("");
    setIsModalOpen(false);
    triggerToast("Tugas baru ditambahkan ke Firestore");
  };

  const handleCompleteTask = async (task: TaskItem) => {
    await updateDoc(doc(db, "tasks", task.id), { is_done: true });
    triggerToast(`Selesai: ${task.title}`);
  };

  const handleDeleteTask = async (task: TaskItem) => {
    await deleteDoc(doc(db, "tasks", task.id));
    triggerToast("Tugas dihapus");
  };

  const handleDeleteMaterial = async (filename: string) => {
    const q = query(collection(db, "materials"), where("filename", "==", filename));
    const snap = await getDocs(q);
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
    triggerToast(`Materi ${filename} dihapus`);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const userText = chatInput.trim();
    if (!userText || isChatLoading) return;

    const updatedMsgs: ChatMsg[] = [...chatMessages, { role: "user", content: userText }];
    setChatMessages(updatedMsgs);
    setChatInput("");
    setIsChatLoading(true);

    try {
      const matSnap = await getDocs(query(collection(db, "materials"), limit(12)));
      const matContext = matSnap.docs
        .map((d) => `[File: ${d.data().filename}]\n${d.data().content}`)
        .join("\n---\n");

      const taskContext = tasks
        .map((t) => `- ${t.title} (${t.course}) | Deadline: ${formatDeadlineID(t.deadline)}`)
        .join("\n");

      const combinedContext = `DAFTAR TUGAS AKTIF:\n${taskContext || "Kosong"}\n\nPOTONGAN MATERI PDF:\n${matContext || "Belum ada PDF."}`;

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userText,
          history: updatedMsgs,
          contextText: combinedContext,
        }),
      });

      const data = await res.json();
      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.reply || "Maaf, coba ulangi lagi ya." },
      ]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Koneksi ke server AI terganggu." },
      ]);
    } finally {
      setIsChatLoading(false);
    }
  };

  if (!authReady) {
    return <div className="min-h-screen bg-[#0B0C0E]" />;
  }

  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-[#0B0C0E] text-zinc-100 flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-2xl bg-[#121417] border border-[#23272F] p-6 sm:p-7 shadow-2xl">
          <div className="flex items-center justify-between mb-6">
            <img
              src="/logo.png"
              alt="Aca Logo"
              className="w-9 h-9 rounded-xl object-cover border border-[#23272F]"
            />
            <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-[#181B20] border border-[#23272F] text-zinc-400 flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-emerald-400" />
              Protected
            </span>
          </div>

          <h1 className="text-lg font-semibold tracking-tight">Aca Academic Workspace</h1>
          <p className="text-xs text-zinc-500 mt-1">
            Masukkan PIN akses untuk menyinkronkan tugas, jadwal KRS, dan materi kuliah.
          </p>

          <form onSubmit={handlePinSubmit} className="mt-6 space-y-4">
            <div>
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                autoFocus
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError(false);
                }}
                placeholder="••••••"
                className={`w-full px-4 py-3 rounded-xl bg-[#0B0C0E] border text-center font-mono text-lg tracking-[0.4em] text-zinc-100 placeholder-zinc-700 focus:outline-none transition ${
                  pinError ? "border-red-500/70" : "border-[#23272F] focus:border-zinc-500"
                }`}
              />
              {pinError && (
                <p className="text-xs text-red-400 mt-2 text-center">
                  PIN tidak sesuai. Coba lagi.
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition cursor-pointer"
            >
              Buka Workspace
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0C0E] text-zinc-100 pb-24">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#23272F] bg-[#0B0C0E]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo.png"
              alt="Aca Logo"
              className="w-8 h-8 rounded-lg object-cover border border-[#23272F] shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm tracking-tight truncate">Aca Workspace</span>
                <span className="text-[10px] sm:text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="hidden xs:inline">Live Sync</span>
                  <span className="xs:hidden">Live</span>
                </span>
              </div>
              <p className="text-xs text-zinc-500 hidden sm:block">
                Academic Companion • Terhubung ke Telegram Bot
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {clock && (
              <div className="hidden md:flex items-center px-3 py-1.5 rounded-lg bg-[#121417] border border-[#23272F] text-xs font-mono text-zinc-400">
                {clock}
              </div>
            )}
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-3 sm:px-3.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tugas</span>
              <span className="hidden sm:inline">Baru</span>
            </button>
            <button
              onClick={handleLock}
              title="Kunci Workspace"
              className="p-2 rounded-lg bg-[#121417] hover:bg-[#181B20] border border-[#23272F] text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
        {/* KPI Bento Row */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl p-4 sm:p-5 bg-[#121417] border border-[#23272F] flex flex-col justify-between">
            <div className="flex items-center justify-between text-zinc-400 gap-1">
              <span className="text-[11px] sm:text-xs font-medium uppercase tracking-wider truncate">
                Tugas Aktif
              </span>
              <CheckCircle2 className="w-4 h-4 text-zinc-500 shrink-0" />
            </div>
            <div className="mt-3 sm:mt-4 flex items-baseline justify-between gap-2">
              <div>
                <span className="text-2xl sm:text-3xl font-semibold tracking-tight">{tasks.length}</span>
                <span className="text-[11px] sm:text-xs text-zinc-500 ml-1">item</span>
              </div>
              <span
                className={`text-[10px] sm:text-xs font-mono px-1.5 sm:px-2 py-0.5 rounded-md border ${
                  urgentCount > 0
                    ? "text-amber-400 bg-amber-500/10 border-amber-500/20"
                    : "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
                }`}
              >
                {urgentCount > 0 ? `${urgentCount} H-1` : "Aman"}
              </span>
            </div>
          </div>

          <div className="rounded-2xl p-4 sm:p-5 bg-[#121417] border border-[#23272F] flex flex-col justify-between">
            <div className="flex items-center justify-between text-zinc-400 gap-1">
              <span className="text-[11px] sm:text-xs font-medium uppercase tracking-wider truncate">
                Kelas ({selectedDay.slice(0, 3)})
              </span>
              <CalendarClock className="w-4 h-4 text-zinc-500 shrink-0" />
            </div>
            <div className="mt-3">
              {daySchedules.length > 0 ? (
                <>
                  <p className="text-xs sm:text-sm font-semibold truncate">{daySchedules[0].course}</p>
                  <p className="text-[11px] sm:text-xs font-mono text-emerald-400 mt-1">
                    {daySchedules[0].start_time} – {daySchedules[0].end_time}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs sm:text-sm font-semibold text-zinc-200">Kosong</p>
                  <p className="text-[11px] sm:text-xs text-zinc-500 mt-1">Hari {selectedDay}</p>
                </>
              )}
            </div>
          </div>

          <div className="rounded-2xl p-4 sm:p-5 bg-[#121417] border border-[#23272F] flex flex-col justify-between">
            <div className="flex items-center justify-between text-zinc-400 gap-1">
              <span className="text-[11px] sm:text-xs font-medium uppercase tracking-wider truncate">
                Materi RAG
              </span>
              <Database className="w-4 h-4 text-zinc-500 shrink-0" />
            </div>
            <div className="mt-3 sm:mt-4 flex items-baseline justify-between gap-1">
              <div>
                <span className="text-2xl sm:text-3xl font-semibold tracking-tight">{materials.length}</span>
                <span className="text-[11px] sm:text-xs text-zinc-500 ml-1">PDF</span>
              </div>
              <span className="text-[10px] sm:text-xs font-mono text-zinc-400">768-d</span>
            </div>
          </div>

          <div className="rounded-2xl p-4 sm:p-5 bg-[#121417] border border-[#23272F] flex flex-col justify-between">
            <div className="flex items-center justify-between text-zinc-400 gap-1">
              <span className="text-[11px] sm:text-xs font-medium uppercase tracking-wider truncate">
                Otomasi
              </span>
              <BellRing className="w-4 h-4 text-zinc-500 shrink-0" />
            </div>
            <div className="mt-3 space-y-1 text-[11px] sm:text-xs">
              <div className="flex items-center justify-between gap-1">
                <span className="text-zinc-400 truncate">Briefing</span>
                <span className="font-mono text-zinc-200 shrink-0">06:00</span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-zinc-400 truncate">Absen & H-1</span>
                <span className="font-mono text-emerald-400 shrink-0">Aktif</span>
              </div>
            </div>
          </div>
        </section>

        {/* Main 12-Col Bento Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Left: Tasks + Rekap Kehadiran (7 cols) */}
          <div className="lg:col-span-7 space-y-5 sm:space-y-6">
            {/* Tasks Card */}
            <div className="rounded-2xl p-4 sm:p-6 bg-[#121417] border border-[#23272F]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 sm:pb-5 border-b border-[#23272F]">
                <div>
                  <h2 className="text-sm sm:text-base font-semibold tracking-tight">
                    Daftar Tugas & Deadline
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Sinkron dua arah dengan <code className="text-zinc-300 font-mono">/tugas</code>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 no-scrollbar">
                  {coursesList.map((c) => (
                    <button
                      key={c}
                      onClick={() => setSelectedCourse(c)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                        selectedCourse === c
                          ? "bg-zinc-100 text-zinc-950"
                          : "bg-[#181B20] text-zinc-400 hover:text-zinc-200 border border-[#23272F]"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-[#23272F]/70 mt-1">
                {filteredTasks.length === 0 ? (
                  <div className="py-10 sm:py-12 text-center">
                    <p className="text-sm font-medium text-zinc-300">Belum ada tanggungan tugas</p>
                    <p className="text-xs text-zinc-500 mt-1">
                      Catat lewat Telegram atau tekan tombol &ldquo;+ Tugas&rdquo; di atas.
                    </p>
                  </div>
                ) : (
                  filteredTasks.map((t) => (
                    <div key={t.id} className="py-3.5 sm:py-4 flex items-start justify-between gap-3 group">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          onClick={() => handleCompleteTask(t)}
                          title="Tandai selesai"
                          className="mt-0.5 w-5 h-5 sm:w-4 sm:h-4 rounded border border-zinc-600 hover:border-emerald-400 active:bg-emerald-500/20 hover:bg-emerald-500/10 transition shrink-0 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span className="text-sm font-medium text-zinc-100 leading-snug break-words">
                              {t.title}
                            </span>
                            {isUrgent(t.deadline) && (
                              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                H-1
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-1.5 text-xs text-zinc-400">
                            <span className="px-2 py-0.5 rounded bg-[#181B20] border border-[#23272F] text-zinc-300 font-medium">
                              {t.course}
                            </span>
                            <span className="font-mono text-[11px] sm:text-xs">
                              {formatDeadlineID(t.deadline)}
                            </span>
                          </div>
                          {t.notes && t.notes !== "-" && (
                            <p className="text-xs text-zinc-500 mt-1.5 break-words">{t.notes}</p>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteTask(t)}
                        title="Hapus tugas"
                        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 text-zinc-500 hover:text-red-400 active:text-red-400 p-1.5 rounded-lg hover:bg-[#181B20] transition cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Rekap Presensi Perkuliahan Card */}
            <div className="rounded-2xl p-4 sm:p-6 bg-[#121417] border border-[#23272F]">
              <div className="flex items-center justify-between pb-4 border-b border-[#23272F]">
                <div>
                  <h2 className="text-sm sm:text-base font-semibold tracking-tight flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-emerald-400" />
                    Rekap Presensi Kuliah
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Target aman syarat UAS minimal 75% • Sinkron <code className="text-zinc-300 font-mono">/absen</code>
                  </p>
                </div>
                <span className="text-xs font-mono text-zinc-400 bg-[#181B20] px-2.5 py-1 rounded-md border border-[#23272F]">
                  {attendanceLogs.filter((l) => l.status === "hadir").length} Hadir
                </span>
              </div>

              {attendanceSummary.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  Belum ada data mata kuliah atau presensi tercatat.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {attendanceSummary.map((item) => {
                    const isSafe = item.pct >= 75;
                    return (
                      <div
                        key={item.course}
                        className="p-3 rounded-xl bg-[#181B20]/50 border border-[#23272F] flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-medium text-zinc-100 line-clamp-1">
                            {item.course}
                          </p>
                          <span
                            className={`text-[11px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                              item.total === 0
                                ? "bg-zinc-800 text-zinc-400"
                                : isSafe
                                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                : "bg-red-500/10 text-red-400 border border-red-500/20"
                            }`}
                          >
                            {item.total === 0 ? "0x" : `${item.pct}%`}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#0B0C0E] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              item.total === 0
                                ? "bg-zinc-700 w-0"
                                : isSafe
                                ? "bg-emerald-400"
                                : "bg-red-400"
                            }`}
                            style={{ width: item.total === 0 ? "0%" : `${item.pct}%` }}
                          />
                        </div>
                        <p className="text-[11px] font-mono text-zinc-500">
                          {item.hadir} dari {item.total} pertemuan
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Schedule & Materials (5 cols) */}
          <div className="lg:col-span-5 space-y-5 sm:space-y-6">
            {/* Schedule Card */}
            <div className="rounded-2xl p-4 sm:p-6 bg-[#121417] border border-[#23272F]">
              <div className="flex items-center justify-between pb-4 border-b border-[#23272F]">
                <div>
                  <h2 className="text-sm sm:text-base font-semibold tracking-tight">
                    Jadwal Kuliah (KRS)
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">Klik absen langsung atau via Telegram</p>
                </div>
                <span className="text-xs font-mono text-zinc-400 bg-[#181B20] px-2.5 py-1 rounded-md border border-[#23272F] shrink-0">
                  {schedules.length} Kelas
                </span>
              </div>

              <div className="grid grid-cols-6 gap-1 sm:gap-1.5 my-4">
                {DAYS.map((d) => (
                  <button
                    key={d}
                    onClick={() => setSelectedDay(d)}
                    className={`py-2 sm:py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                      selectedDay === d
                        ? "bg-zinc-100 text-zinc-950"
                        : "bg-[#181B20]/60 text-zinc-400 hover:text-zinc-200 border border-[#23272F]"
                    }`}
                  >
                    {d.slice(0, 3)}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5">
                {daySchedules.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-6 text-center">
                    Tidak ada jadwal kuliah pada hari {selectedDay}.
                  </p>
                ) : (
                  daySchedules.map((c) => {
                    const todayStatus =
                      selectedDay === todayDayName ? attendanceTodayMap[c.id] : undefined;

                    return (
                      <div
                        key={c.id}
                        className="p-3 sm:p-3.5 rounded-xl bg-[#181B20]/60 border border-[#23272F] space-y-2.5"
                      >
                        <div className="flex flex-col xs:flex-row xs:items-center justify-between gap-2 sm:gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-zinc-100 truncate">{c.course}</p>
                            <p className="text-xs text-zinc-500 mt-0.5 flex items-center gap-1.5">
                              <MapPin className="w-3 h-3 text-zinc-500 shrink-0" />
                              <span className="truncate">{c.room || "-"}</span>
                            </p>
                          </div>
                          <span className="text-[11px] sm:text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 rounded-md self-start xs:self-auto shrink-0">
                            {c.start_time} – {c.end_time}
                          </span>
                        </div>

                        {/* Tombol Absen Hari Ini */}
                        {selectedDay === todayDayName && (
                          <div className="pt-2 border-t border-[#23272F]/70 flex items-center justify-between gap-2">
                            {todayStatus === "hadir" ? (
                              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                ✓ Tercatat Hadir Hari Ini
                              </span>
                            ) : todayStatus === "libur" ? (
                              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">
                                🚫 Kelas Libur / Online
                              </span>
                            ) : (
                              <span className="text-[11px] text-zinc-500">Presensi hari ini:</span>
                            )}

                            <div className="flex items-center gap-1.5 ml-auto">
                              <button
                                onClick={() => handleMarkAttendance(c, "hadir")}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                                  todayStatus === "hadir"
                                    ? "bg-emerald-500 text-zinc-950 font-semibold"
                                    : "bg-[#121417] hover:bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                }`}
                              >
                                Hadir
                              </button>
                              <button
                                onClick={() => handleMarkAttendance(c, "libur")}
                                className={`px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                                  todayStatus === "libur"
                                    ? "bg-zinc-300 text-zinc-950 font-semibold"
                                    : "bg-[#121417] hover:bg-zinc-800 text-zinc-400 border border-[#23272F]"
                                }`}
                              >
                                Libur
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Knowledge Base Materials Card */}
            <div className="rounded-2xl p-4 sm:p-6 bg-[#121417] border border-[#23272F]">
              <div className="flex items-center justify-between pb-4 border-b border-[#23272F]">
                <div>
                  <h2 className="text-sm sm:text-base font-semibold tracking-tight">
                    Knowledge Base PDF
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">Siap untuk tanya jawab & auto-quiz</p>
                </div>
                <span className="text-xs font-mono text-zinc-400">/materi</span>
              </div>

              <div className="mt-3 space-y-2">
                {materials.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-5 text-center">
                    Belum ada file PDF materi tersimpan.
                  </p>
                ) : (
                  materials.map((m) => (
                    <div
                      key={m.filename}
                      className="p-3 rounded-xl bg-[#181B20]/40 border border-[#23272F]/80 flex items-center justify-between gap-2 sm:gap-3 group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-zinc-400 shrink-0" />
                        <span className="text-xs font-medium text-zinc-200 truncate">
                          {m.filename}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono text-zinc-500">
                          {m.chunks} chunks
                        </span>
                        <button
                          onClick={() => handleDeleteMaterial(m.filename)}
                          title="Hapus materi"
                          className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 text-zinc-500 hover:text-red-400 active:text-red-400 p-1 transition cursor-pointer"
                        >
                          <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Floating Quick-Chat Button */}
      <button
        onClick={() => setIsChatOpen(!isChatOpen)}
        className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 px-4 py-3 sm:py-2.5 rounded-full bg-zinc-100 hover:bg-white text-zinc-950 font-semibold sm:font-medium text-xs shadow-2xl flex items-center gap-2 transition cursor-pointer"
      >
        <MessageSquare className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
        <span>Tanya Aca</span>
      </button>

      {/* Responsive Quick-Chat Drawer */}
      {isChatOpen && (
        <div className="fixed inset-x-3 bottom-16 sm:inset-x-auto sm:bottom-16 sm:right-5 z-50 sm:w-96 h-[70dvh] sm:h-[460px] max-h-[540px] rounded-2xl bg-[#121417] border border-[#23272F] shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-[#23272F] bg-[#181B20]/90 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <div>
                <p className="text-xs font-semibold text-zinc-100">Aca Study Assistant</p>
                <p className="text-[10px] text-zinc-500">Terhubung ke PDF & Tugas Aktif</p>
              </div>
            </div>
            <button
              onClick={() => setIsChatOpen(false)}
              className="p-1 text-zinc-500 hover:text-zinc-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 text-xs">
            {chatMessages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 whitespace-pre-wrap leading-relaxed break-words ${
                    m.role === "user"
                      ? "bg-zinc-100 text-zinc-950 font-medium"
                      : "bg-[#181B20] text-zinc-200 border border-[#23272F]"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {isChatLoading && (
              <div className="flex justify-start">
                <div className="rounded-2xl px-3.5 py-2 bg-[#181B20] border border-[#23272F] text-zinc-400 font-mono text-[11px]">
                  Aca sedang membaca materi...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={handleSendChat}
            className="p-2.5 sm:p-3 border-t border-[#23272F] bg-[#0B0C0E] flex items-center gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Tanya materi PDF atau tugas..."
              className="flex-1 px-3 py-2 rounded-xl bg-[#121417] border border-[#23272F] text-sm sm:text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-500"
            />
            <button
              type="submit"
              disabled={isChatLoading}
              className="p-2.5 sm:p-2 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 disabled:opacity-50 transition cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Add Task Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4">
          <div className="bg-[#121417] border border-[#23272F] rounded-2xl w-full max-w-md p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3.5 sm:pb-4 border-b border-[#23272F]">
              <h3 className="text-sm font-semibold">Tambah Tugas ke Firestore</h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-zinc-500 hover:text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddTask} className="mt-4 space-y-3.5 sm:space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Judul Tugas
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Implementasi Pointer & Array 2D"
                  className="w-full px-3.5 py-2.5 sm:py-2 rounded-lg bg-[#0B0C0E] border border-[#23272F] text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-500"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Mata Kuliah
                  </label>
                  <input
                    type="text"
                    required
                    value={course}
                    onChange={(e) => setCourse(e.target.value)}
                    placeholder="Algoritma"
                    className="w-full px-3.5 py-2.5 sm:py-2 rounded-lg bg-[#0B0C0E] border border-[#23272F] text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Deadline
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full px-3.5 py-2.5 sm:py-2 rounded-lg bg-[#0B0C0E] border border-[#23272F] text-sm sm:text-xs font-mono text-zinc-100 focus:outline-none focus:border-zinc-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Kumpul format .c di LMS"
                  className="w-full px-3.5 py-2.5 sm:py-2 rounded-lg bg-[#0B0C0E] border border-[#23272F] text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-500"
                />
              </div>
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 sm:py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition cursor-pointer"
                >
                  Simpan Tugas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-16 left-4 sm:left-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#181B20] border border-[#23272F] text-xs text-zinc-200 shadow-xl max-w-[calc(100vw-2rem)]">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
  );
}