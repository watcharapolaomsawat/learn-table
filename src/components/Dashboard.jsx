import React, { useRef, useState } from 'react';
import {
  Users,
  BookOpen,
  Layers,
  DoorOpen,
  Upload,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Wand2,
  CalendarDays,
} from 'lucide-react';
import { HARD_CONSTRAINTS } from '../constants/schedule';
import { computeTeacherHoursMap } from '../utils/scheduler';
import { parseLearnTableWorkbook } from '../utils/excelImporter';

export default function Dashboard({
  data,
  activeTermId,
  onSeedDefault,
  onImportWorkbook,
  onNavigate,
  timetable,
}) {
  const fileInputRef = useRef(null);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState(null);

  const teacherHours = computeTeacherHoursMap(data.assignments, activeTermId);
  const activeAssignments = data.assignments.filter((a) => a.termId === activeTermId);

  const validTeachersCount = data.teachers.filter((t) => {
    const h = teacherHours.get(t.id) || 0;
    return h >= HARD_CONSTRAINTS.MIN_TEACHER_HOURS && h <= HARD_CONSTRAINTS.MAX_TEACHER_HOURS;
  }).length;

  const handleExcelFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportMsg(null);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseLearnTableWorkbook(buffer);
      await onImportWorkbook(parsed);
      setImportMsg({
        type: 'success',
        text: `นำเข้าสำเร็จ: ครู ${parsed.teachers.length} คน, กลุ่มเรียน ${parsed.studentGroups.length} กลุ่ม, รายวิชา ${parsed.subjects.length} วิชา, ภาระงาน ${parsed.assignments.length} รายการ`,
        warnings: parsed.warnings,
      });
    } catch (err) {
      setImportMsg({ type: 'error', text: `ไม่สามารถอ่านไฟล์ Excel ได้: ${err.message}` });
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleSeedClick = async () => {
    setImporting(true);
    setImportMsg(null);
    try {
      await onSeedDefault();
      setImportMsg({
        type: 'success',
        text: 'โหลดข้อมูลตั้งต้นจากไฟล์ Excel (วิทยาลัยเทคนิคระยอง) เข้าสู่ Firebase Firestore เรียบร้อยแล้ว',
      });
    } catch (err) {
      setImportMsg({ type: 'error', text: `เกิดข้อผิดพลาด: ${err.message}` });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">ภาพรวมระบบจัดตารางสอน</h2>
          <p className="text-sm text-slate-500 mt-1">
            {data.schoolSettings?.schoolName || 'วิทยาลัยเทคนิคระยอง'} • แผนกวิชา{' '}
            {data.departments[0]?.name || 'เทคโนโลยีสารสนเทศและการสื่อสาร'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleExcelFile}
            className="hidden"
          />
          <button
            onClick={handleSeedClick}
            disabled={importing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium shadow-sm disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            {importing ? 'กำลังนำเข้า...' : 'โหลดข้อมูลตั้งต้น (จาก Excel ต้นฉบับ)'}
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium shadow-sm disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            อัปโหลดไฟล์ Excel (.xlsx)
          </button>
        </div>
      </div>

      {importMsg && (
        <div
          className={`p-4 rounded-xl border text-sm ${
            importMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <p className="font-medium">{importMsg.text}</p>
          {importMsg.warnings?.length > 0 && (
            <ul className="mt-2 list-disc list-inside text-xs text-amber-800 space-y-0.5">
              {importMsg.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500">ครูผู้สอน</span>
            <Users className="w-5 h-5 text-indigo-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{data.teachers.length} คน</p>
          <p className="text-xs text-slate-500 mt-1">
            ผ่านเกณฑ์ 18–50 คาบ: {validTeachersCount}/{data.teachers.length} คน
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500">กลุ่มเรียน</span>
            <Layers className="w-5 h-5 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{data.studentGroups.length} กลุ่ม</p>
          <p className="text-xs text-slate-500 mt-1">
            ปวช. {data.studentGroups.filter((g) => g.level === 'ปวช.').length} • ปวส.{' '}
            {data.studentGroups.filter((g) => g.level === 'ปวส.').length}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500">รายวิชา / ภาระงาน</span>
            <BookOpen className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">
            {data.subjects.length} / {activeAssignments.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">รายวิชาทั้งหมด / มอบหมายในเทอมนี้</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500">ห้องเรียน & ตารางล่าสุด</span>
            <DoorOpen className="w-5 h-5 text-sky-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{data.rooms.length} ห้อง</p>
          <p className="text-xs text-slate-500 mt-1">
            {timetable?.entries?.length
              ? `จัดตารางแล้ว ${timetable.entries.filter((e) => e.type === 'subject').length} คาบสอน`
              : 'ยังไม่ได้สร้างตารางสอนเทอมนี้'}
          </p>
        </div>
      </div>

      {/* Teacher Hours 18-50 Monitor */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-semibold text-slate-900">
              ตรวจสอบภาระงานสอนครูรายบุคคล (Hard Constraint: 18–50 คาบ/สัปดาห์)
            </h3>
            <p className="text-xs text-slate-500">
              นับเฉพาะคาบสอนรายวิชา (ไม่รวมคาบกิจกรรมวันพุธและ Home Room)
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => onNavigate('assignments')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium"
            >
              ปรับภาระงานสอน
            </button>
            <button
              onClick={() => onNavigate('scheduler')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
            >
              <Wand2 className="w-3.5 h-3.5" />
              ไปหน้าจัดตาราง
            </button>
          </div>
        </div>

        {data.teachers.length === 0 ? (
          <div className="text-center py-8 text-slate-500 text-sm">
            ยังไม่มีข้อมูลในระบบ กดปุ่ม <strong>"โหลดข้อมูลตั้งต้น (จาก Excel ต้นฉบับ)"</strong> ด้านบนเพื่อเริ่มต้นได้เลยครับ
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.teachers.map((t) => {
              const hours = teacherHours.get(t.id) || 0;
              const ok =
                hours >= HARD_CONSTRAINTS.MIN_TEACHER_HOURS &&
                hours <= HARD_CONSTRAINTS.MAX_TEACHER_HOURS;
              const pct = Math.min(100, Math.round((hours / HARD_CONSTRAINTS.MAX_TEACHER_HOURS) * 100));
              return (
                <div
                  key={t.id}
                  className={`p-3 rounded-lg border ${
                    ok ? 'border-slate-200 bg-slate-50/60' : 'border-amber-300 bg-amber-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-800 truncate pr-2">{t.fullName}</span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                        ok ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      {hours} คาบ
                    </span>
                  </div>
                  <div className="mt-2 h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${ok ? 'bg-emerald-500' : 'bg-amber-500'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Rules Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="font-semibold text-slate-900 mb-3">เงื่อนไขบังคับ (Hard Constraints)</h3>
          <ul className="space-y-2 text-sm text-slate-600">
            <li>• จัดตารางวันจันทร์–ศุกร์ วันละ 11 คาบ (คาบ 1: 08:30 น. – คาบ 11 จบ 19:30 น.)</li>
            <li>• ผู้เรียนทุกกลุ่มต้องมีคาบพัก 1 คาบต่อวัน ในคาบที่ 4 (11:30–12:30) หรือคาบที่ 5 (12:30–13:30)</li>
            <li>• ครูแต่ละคนมีคาบสอน 18–50 คาบต่อสัปดาห์</li>
            <li>• วันพุธ คาบ 8–9 (15:30–17:30) สงวนไว้สำหรับคาบกิจกรรม</li>
            <li>• ห้ามตารางครู กลุ่มเรียน และห้องเรียนชนกัน</li>
          </ul>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="font-semibold text-slate-900 mb-3">เงื่อนไขรอง (Soft Constraints)</h3>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>• กำหนดวัน/คาบที่ครูบางคนไม่สะดวกสอน (ระบบพยายามหลีกเลี่ยงเป็นอันดับแรก)</li>
              <li>• กำหนดวัน/คาบ Home Room 1 คาบ/สัปดาห์ สำหรับครูที่ปรึกษาแต่ละท่าน</li>
            </ul>
          </div>
          {timetable?.entries?.length > 0 && (
            <button
              onClick={() => onNavigate('timetable')}
              className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium"
            >
              <CalendarDays className="w-4 h-4" />
              เปิดดูตารางสอนและพิมพ์
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
