import React from 'react';
import {
  LayoutDashboard,
  Database,
  BookOpenCheck,
  Wand2,
  CalendarDays,
  GraduationCap,
  Cloud,
  RefreshCw,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'ภาพรวมระบบ', icon: LayoutDashboard },
  { id: 'master', label: 'ข้อมูลพื้นฐาน (CRUD)', icon: Database },
  { id: 'assignments', label: 'กำหนดภาระงานสอน', icon: BookOpenCheck },
  { id: 'scheduler', label: 'จัดตารางสอนอัตโนมัติ', icon: Wand2 },
  { id: 'timetable', label: 'ตารางสอน & พิมพ์', icon: CalendarDays },
];

export default function Sidebar({
  activePage,
  onNavigate,
  terms,
  activeTermId,
  onSelectTerm,
  schoolName,
  isSyncing,
  onRefresh,
}) {
  return (
    <aside className="no-print w-full md:w-64 shrink-0 bg-slate-900 text-slate-100 flex flex-col justify-between min-h-screen md:sticky md:top-0 md:h-screen">
      <div>
        <div className="p-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500 flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight text-white">Learn Table</h1>
              <p className="text-xs text-slate-400 truncate max-w-[160px]">
                {schoolName || 'ระบบจัดตารางสอน'}
              </p>
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-[11px] uppercase tracking-wider text-slate-400 mb-1">
              ภาคเรียนที่ใช้งาน
            </label>
            <select
              value={activeTermId}
              onChange={(e) => onSelectTerm(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {terms.length === 0 && <option value="">ยังไม่มีภาคเรียน</option>}
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  ภาคเรียน {t.label || `${t.term}/${t.academicYear}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <nav className="p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-800 text-xs text-slate-400 space-y-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-emerald-400">
            <Cloud className="w-3.5 h-3.5" />
            Firebase Firestore
          </span>
          <button
            onClick={onRefresh}
            disabled={isSyncing}
            title="ซิงค์ข้อมูลล่าสุดจาก Firestore"
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <p className="text-[11px] text-slate-500">
          จ.–ศ. • 11 คาบ (08:30–19:30)
        </p>
      </div>
    </aside>
  );
}
