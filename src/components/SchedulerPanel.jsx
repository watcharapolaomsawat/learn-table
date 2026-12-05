import React, { useMemo, useState } from 'react';
import {
  Wand2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  CalendarDays,
  ShieldCheck,
} from 'lucide-react';
import { generateTimetable, validatePreSchedule } from '../utils/scheduler';

export default function SchedulerPanel({
  data,
  activeTermId,
  timetable,
  onSaveTimetable,
  onNavigate,
}) {
  const [strictTeacherHours, setStrictTeacherHours] = useState(true);
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState(null);

  const preCheck = useMemo(
    () =>
      validatePreSchedule({
        termId: activeTermId,
        teachers: data.teachers,
        studentGroups: data.studentGroups,
        rooms: data.rooms,
        subjects: data.subjects,
        assignments: data.assignments,
      }),
    [activeTermId, data]
  );

  const handleRun = async () => {
    setRunning(true);
    try {
      const result = generateTimetable({
        termId: activeTermId,
        teachers: data.teachers,
        studentGroups: data.studentGroups,
        rooms: data.rooms,
        subjects: data.subjects,
        assignments: data.assignments,
        strictTeacherHours,
      });
      setLastResult(result);
      if (!result.blockedByPreCheck && result.entries.length > 0) {
        await onSaveTimetable(activeTermId, {
          id: activeTermId,
          termId: activeTermId,
          entries: result.entries,
          report: result.report,
          generatedAt: result.generatedAt,
        });
      }
    } finally {
      setRunning(false);
    }
  };

  const activeReport = lastResult?.report || timetable?.report || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">จัดตารางสอนอัตโนมัติ</h2>
          <p className="text-sm text-slate-500">
            ประมวลผลตารางสอนตาม Hard Constraints และ Soft Constraints พร้อมบันทึกลง Firestore
          </p>
        </div>
        <button
          onClick={handleRun}
          disabled={running || (strictTeacherHours && !preCheck.isValid)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Wand2 className="w-4 h-4" />
          {running ? 'กำลังจัดตารางสอน...' : 'เริ่มจัดตารางสอนอัตโนมัติ'}
        </button>
      </div>

      {/* Mode toggle & Pre-check */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className={`w-5 h-5 ${preCheck.isValid ? 'text-emerald-600' : 'text-amber-600'}`}
            />
            <h3 className="font-semibold text-slate-900">
              ตรวจสอบความพร้อมก่อนจัดตาราง (Pre-Check)
            </h3>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer bg-slate-100 px-3 py-1.5 rounded-lg">
            <input
              type="checkbox"
              checked={strictTeacherHours}
              onChange={(e) => setStrictTeacherHours(e.target.checked)}
              className="rounded text-indigo-600"
            />
            <span>บังคับครูทุกคนต้องมี 18–50 คาบก่อนจัดตาราง (Hard Constraint)</span>
          </label>
        </div>

        {preCheck.isValid ? (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              ข้อมูลพร้อมสำหรับการจัดตาราง ({preCheck.termAssignmentsCount} รายการภาระงานสอน)
            </span>
          </div>
        ) : (
          <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 space-y-2">
            <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>พบจุดที่ยังไม่ผ่านเกณฑ์ Hard Constraint ({preCheck.errors.length} รายการ)</span>
            </div>
            <ul className="list-disc list-inside text-xs text-amber-800 space-y-1 max-h-48 overflow-y-auto">
              {preCheck.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
            {strictTeacherHours && (
              <p className="text-xs text-slate-600 pt-1">
                * สามารถไปปรับชั่วโมงสอนในหน้า <strong>กำหนดภาระงานสอน</strong> หรือปิดสวิตช์ด้านบนชั่วคราวเพื่อทดลองจัดตารางด้วยข้อมูลที่มีอยู่ได้
              </p>
            )}
          </div>
        )}
      </div>

      {/* Result Report */}
      {activeReport && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-slate-900">ผลลัพธ์การจัดตารางสอนล่าสุด</h3>
              <p className="text-xs text-slate-500">
                คะแนนความพึงพอใจ Soft Constraints: {activeReport.softScore}/100
              </p>
            </div>
            <button
              onClick={() => onNavigate('timetable')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium"
            >
              <CalendarDays className="w-4 h-4" />
              เปิดดู / แก้ไข / พิมพ์ตารางสอน
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              className={`p-4 rounded-xl border ${
                activeReport.hardPassed
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-red-50/70 border-red-200'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm mb-2">
                {activeReport.hardPassed ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-900">Hard Constraints: ผ่านทั้งหมด</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-red-600" />
                    <span className="text-red-900">
                      Hard Constraints: พบข้อขัดแย้ง ({activeReport.hardViolations.length})
                    </span>
                  </>
                )}
              </div>
              {activeReport.hardViolations.length > 0 ? (
                <ul className="list-disc list-inside text-xs text-red-800 space-y-1 max-h-48 overflow-y-auto">
                  {activeReport.hardViolations.map((v, i) => (
                    <li key={i}>{v}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-emerald-700">
                  ไม่มีคาบชน พักกลางวันครบทุกกลุ่ม วันพุธคาบ 8-9 ว่างสำหรับกิจกรรม และคาบสอนครูอยู่ในเกณฑ์
                </p>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 mb-2">
                <AlertTriangle
                  className={`w-4 h-4 ${
                    activeReport.softViolations.length === 0 ? 'text-emerald-600' : 'text-amber-500'
                  }`}
                />
                <span>
                  Soft Constraints: แจ้งเตือน {activeReport.softViolations.length} รายการ
                </span>
              </div>
              {activeReport.softViolations.length > 0 ? (
                <ul className="list-disc list-inside text-xs text-slate-700 space-y-1 max-h-48 overflow-y-auto">
                  {activeReport.softViolations.map((v, i) => (
                    <li key={i}>{v}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-emerald-700">
                  ตรงตามเวลาไม่สะดวกสอนของครูและคาบ Home Room ที่ระบุไว้ครบทั้งหมด
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
