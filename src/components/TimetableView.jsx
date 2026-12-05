import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Printer,
  FileSpreadsheet,
  ArrowRightLeft,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  DAYS,
  PERIODS,
  FLAG_CEREMONY,
  HARD_CONSTRAINTS,
  isWedActivitySlot,
} from '../constants/schedule';
import { validateTimetable } from '../utils/scheduler';

export default function TimetableView({ data, activeTermId, timetable, onSaveTimetable }) {
  const [viewBy, setViewBy] = useState('teacher'); // 'teacher' | 'group' | 'room'
  const [selectedId, setSelectedId] = useState('');
  const [movingEntry, setMovingEntry] = useState(null);
  const [saving, setSaving] = useState(false);

  const teacherMap = useMemo(() => new Map(data.teachers.map((t) => [t.id, t])), [data.teachers]);
  const groupMap = useMemo(
    () => new Map(data.studentGroups.map((g) => [g.id, g])),
    [data.studentGroups]
  );
  const roomMap = useMemo(() => new Map(data.rooms.map((r) => [r.id, r])), [data.rooms]);
  const subjectMap = useMemo(() => new Map(data.subjects.map((s) => [s.id, s])), [data.subjects]);

  const activeTerm = data.terms.find((t) => t.id === activeTermId);
  const entries = timetable?.entries || [];

  // Default selected entity
  const entityOptions =
    viewBy === 'teacher'
      ? data.teachers.map((t) => ({ id: t.id, label: t.fullName }))
      : viewBy === 'group'
        ? data.studentGroups.map((g) => ({ id: g.id, label: `${g.shortName} — ${g.name}` }))
        : data.rooms.map((r) => ({ id: r.id, label: `${r.code} — ${r.name}` }));

  const currentId = entityOptions.some((o) => o.id === selectedId)
    ? selectedId
    : entityOptions[0]?.id || '';

  const filteredEntries = useMemo(() => {
    if (!currentId) return [];
    return entries.filter((e) => {
      if (e.type === 'activity') {
        if (viewBy === 'room') return false;
        return true;
      }
      if (viewBy === 'teacher') return e.teacherId === currentId;
      if (viewBy === 'group') return (e.groupIds || []).includes(currentId);
      if (viewBy === 'room') return e.roomId === currentId;
      return false;
    });
  }, [entries, viewBy, currentId]);

  const cellMap = useMemo(() => {
    const m = new Map();
    for (const e of filteredEntries) {
      const key = `${e.day}-${e.period}`;
      if (!m.has(key)) m.set(key, []);
      m.get(key).push(e);
    }
    return m;
  }, [filteredEntries]);

  // Summary subjects for header table (matching ตัวอย่างตารางสอน)
  const subjectSummaryRows = useMemo(() => {
    const bySubj = new Map();
    for (const e of filteredEntries) {
      if (e.type === 'activity') {
        const key = HARD_CONSTRAINTS.ACTIVITY_CODE;
        if (!bySubj.has(key)) {
          bySubj.set(key, {
            code: HARD_CONSTRAINTS.ACTIVITY_CODE,
            name: HARD_CONSTRAINTS.ACTIVITY_NAME,
            t: 0,
            p: 2,
            c: 0,
            h: 0,
          });
        }
        bySubj.get(key).h += 1;
      } else if (e.type === 'homeroom') {
        const key = 'HOMEROOM';
        if (!bySubj.has(key)) {
          bySubj.set(key, {
            code: 'HR',
            name: 'กิจกรรมโฮมรูม (Home Room)',
            t: 0,
            p: 1,
            c: 0,
            h: 0,
          });
        }
        bySubj.get(key).h += 1;
      } else if (e.type === 'subject') {
        const subj = subjectMap.get(e.subjectId);
        const key = e.subjectCode || e.subjectId;
        if (!bySubj.has(key)) {
          bySubj.set(key, {
            code: key,
            name: subj?.name || e.subjectName || '',
            t: Number(subj?.theoryHours) || 0,
            p: Number(subj?.practiceHours) || 0,
            c: Number(subj?.credits) || 0,
            h: 0,
          });
        }
        bySubj.get(key).h += 1;
      }
    }
    return Array.from(bySubj.values());
  }, [filteredEntries, subjectMap]);

  const totals = subjectSummaryRows.reduce(
    (acc, r) => ({
      t: acc.t + r.t,
      p: acc.p + r.p,
      c: acc.c + r.c,
      h: acc.h + r.h,
    }),
    { t: 0, p: 0, c: 0, h: 0 }
  );

  const liveReport = useMemo(() => {
    if (entries.length === 0) return null;
    return validateTimetable(entries, {
      teachers: data.teachers,
      studentGroups: data.studentGroups,
      rooms: data.rooms,
      subjects: data.subjects,
      assignments: data.assignments,
      termId: activeTermId,
    });
  }, [entries, data, activeTermId]);

  const moveSlot = async (targetDay, targetPeriod) => {
    if (!movingEntry) return;
    if (isWedActivitySlot(targetDay, targetPeriod)) {
      alert('วันพุธ คาบที่ 8–9 สงวนไว้สำหรับคาบกิจกรรม ไม่สามารถย้ายมาทับได้');
      return;
    }

    const updated = entries.map((e) =>
      e.id === movingEntry.id ? { ...e, day: targetDay, period: targetPeriod } : e
    );

    const report = validateTimetable(updated, {
      teachers: data.teachers,
      studentGroups: data.studentGroups,
      rooms: data.rooms,
      subjects: data.subjects,
      assignments: data.assignments,
      termId: activeTermId,
    });

    setSaving(true);
    try {
      await onSaveTimetable(activeTermId, {
        ...timetable,
        id: activeTermId,
        termId: activeTermId,
        entries: updated,
        report,
      });
      setMovingEntry(null);
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    const titleLabel =
      entityOptions.find((o) => o.id === currentId)?.label || 'ตารางสอน';
    const aoa = [
      [data.schoolSettings?.schoolName || 'วิทยาลัยเทคนิคระยอง'],
      [`ตารางสอน: ${titleLabel}`, `ภาคเรียน ${activeTerm?.label || activeTermId}`],
      [],
      ['วัน/คาบ', FLAG_CEREMONY.time, ...PERIODS.map((p) => `${p.label} (${p.time})`)],
    ];
    for (const d of DAYS) {
      const row = [d.name, FLAG_CEREMONY.label];
      for (const p of PERIODS) {
        const list = cellMap.get(`${d.id}-${p.id}`) || [];
        if (list.length === 0) {
          row.push('');
        } else {
          row.push(
            list
              .map((e) => {
                if (e.type === 'activity') return `${e.subjectCode} ${e.subjectName}`;
                const gNames = (e.groupIds || [])
                  .map((gid) => groupMap.get(gid)?.shortName || gid)
                  .join(',');
                const roomCode = roomMap.get(e.roomId)?.code || '';
                return `${e.subjectCode} ${roomCode} ${gNames}`.trim();
              })
              .join(' / ')
          );
        }
      }
      aoa.push(row);
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ตารางสอน');
    XLSX.writeFile(wb, `timetable-${currentId || 'export'}.xlsx`);
  };

  const currentTeacher = viewBy === 'teacher' ? teacherMap.get(currentId) : null;
  const currentGroup = viewBy === 'group' ? groupMap.get(currentId) : null;
  const currentRoom = viewBy === 'room' ? roomMap.get(currentId) : null;
  const deptName = data.departments[0]?.name || 'เทคโนโลยีสารสนเทศและการสื่อสาร';

  return (
    <div className="space-y-5">
      {/* Controls bar (hidden on print) */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-100">
            {[
              { id: 'teacher', label: 'รายครูผู้สอน' },
              { id: 'group', label: 'รายกลุ่มเรียน' },
              { id: 'room', label: 'รายห้องเรียน' },
            ].map((mode) => (
              <button
                key={mode.id}
                onClick={() => {
                  setViewBy(mode.id);
                  setSelectedId('');
                  setMovingEntry(null);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                  viewBy === mode.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <select
            value={currentId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setMovingEntry(null);
            }}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white min-w-[240px]"
          >
            {entityOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportExcel}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            ส่งออก Excel
          </button>
          <button
            onClick={() => window.print()}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shadow-sm disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            พิมพ์ตารางสอน (A4 แนวนอน)
          </button>
        </div>
      </div>

      {/* Live Validation Banner (hidden on print) */}
      {liveReport && (
        <div
          className={`no-print p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
            liveReport.hardPassed
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {liveReport.hardPassed ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-600" />
            )}
            <span>
              {liveReport.hardPassed
                ? `ตารางสอนผ่าน Hard Constraints ครบทุกข้อ • Soft Score ${liveReport.softScore}/100`
                : `พบข้อขัดแย้ง Hard Constraints ${liveReport.hardViolations.length} จุด: ${liveReport.hardViolations[0]}`}
            </span>
          </div>
          <span className="text-slate-600">
            * คลิกที่ช่องวิชาในตารางเพื่อย้ายคาบด้วยตนเอง (ระบบตรวจการชนให้อัตโนมัติ)
          </span>
        </div>
      )}

      {/* Move mode banner */}
      {movingEntry && (
        <div className="no-print p-3 rounded-xl bg-indigo-50 border border-indigo-300 text-indigo-900 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2 font-medium">
            <ArrowRightLeft className="w-4 h-4" />
            <span>
              กำลังเลือกย้ายคาบ: <strong>{movingEntry.subjectCode}</strong> (จาก{' '}
              {DAYS[movingEntry.day - 1]?.name} คาบ {movingEntry.period}) — คลิกที่ช่องว่างในตารางเพื่อวางคาบ
              {saving ? ' (กำลังบันทึก...)' : ''}
            </span>
          </div>
          <button
            onClick={() => setMovingEntry(null)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-indigo-200 text-indigo-700"
          >
            <X className="w-3.5 h-3.5" /> ยกเลิก
          </button>
        </div>
      )}

      {entries.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 text-sm">
          ยังไม่มีข้อมูลตารางสอนสำหรับภาคเรียนนี้ กรุณาไปที่เมนู <strong>จัดตารางสอนอัตโนมัติ</strong> เพื่อสร้างตาราง
        </div>
      ) : (
        /* Printable Sheet Layout matching ตัวอย่างตารางสอน */
        <div className="print-only-container bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4 font-sarabun">
          {/* Header Block */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Info */}
            <div className="lg:col-span-5 text-xs space-y-1 border border-slate-300 rounded-lg p-3 bg-slate-50/40">
              <div className="font-bold text-base text-slate-900">
                {data.schoolSettings?.schoolName || 'วิทยาลัยเทคนิคระยอง'}
              </div>
              <div className="font-semibold text-slate-700">
                ภาคเรียน {activeTerm?.label || activeTermId}
              </div>
              {currentTeacher && (
                <>
                  <div>
                    <span className="font-semibold">ผู้สอน:</span> {currentTeacher.fullName}
                  </div>
                  <div>
                    <span className="font-semibold">วุฒิการศึกษา:</span>{' '}
                    {currentTeacher.degree || '-'}
                  </div>
                  <div>
                    <span className="font-semibold">แผนกวิชา:</span> {deptName}
                  </div>
                  <div>
                    <span className="font-semibold">หน้าที่พิเศษ:</span>{' '}
                    {currentTeacher.position || '-'}
                  </div>
                </>
              )}
              {currentGroup && (
                <>
                  <div>
                    <span className="font-semibold">กลุ่มเรียน:</span> {currentGroup.name} (
                    {currentGroup.shortName})
                  </div>
                  <div>
                    <span className="font-semibold">ระดับ:</span> {currentGroup.level} ชั้นปีที่{' '}
                    {currentGroup.yearLevel}
                  </div>
                  <div>
                    <span className="font-semibold">แผนกวิชา:</span> {deptName}
                  </div>
                  <div>
                    <span className="font-semibold">จำนวนนักศึกษา:</span>{' '}
                    {currentGroup.studentCount || 25} คน
                  </div>
                </>
              )}
              {currentRoom && (
                <>
                  <div>
                    <span className="font-semibold">ห้องเรียน:</span> {currentRoom.code} —{' '}
                    {currentRoom.name}
                  </div>
                  <div>
                    <span className="font-semibold">ความจุ:</span> {currentRoom.capacity} ที่นั่ง
                  </div>
                  <div>
                    <span className="font-semibold">แผนกวิชา:</span> {deptName}
                  </div>
                </>
              )}
            </div>

            {/* Right Subject Summary Table */}
            <div className="lg:col-span-7 overflow-x-auto">
              <table className="w-full text-[11px] border-collapse border border-slate-400">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-400 px-2 py-1 text-left">รหัสวิชา</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">ชื่อรายวิชา</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-center">ท.</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-center">ป.</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-center">น.</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-center">ช.</th>
                  </tr>
                </thead>
                <tbody>
                  {subjectSummaryRows.map((row) => (
                    <tr key={row.code}>
                      <td className="border border-slate-300 px-2 py-0.5 font-mono">{row.code}</td>
                      <td className="border border-slate-300 px-2 py-0.5">{row.name}</td>
                      <td className="border border-slate-300 px-1.5 py-0.5 text-center">{row.t}</td>
                      <td className="border border-slate-300 px-1.5 py-0.5 text-center">{row.p}</td>
                      <td className="border border-slate-300 px-1.5 py-0.5 text-center">{row.c}</td>
                      <td className="border border-slate-300 px-1.5 py-0.5 text-center font-semibold">
                        {row.h}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan="2" className="border border-slate-400 px-2 py-1 text-right">
                      รวม
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-center">{totals.t}</td>
                    <td className="border border-slate-400 px-1.5 py-1 text-center">{totals.p}</td>
                    <td className="border border-slate-400 px-1.5 py-1 text-center">{totals.c}</td>
                    <td className="border border-slate-400 px-1.5 py-1 text-center">{totals.h}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Main Timetable Grid */}
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse border border-slate-500 table-fixed min-w-[920px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-1.5 py-1.5 w-20">เวลา</th>
                  <th className="border border-slate-400 px-1 py-1.5 w-14 text-[10px]">
                    {FLAG_CEREMONY.time}
                  </th>
                  {PERIODS.map((p) => (
                    <th key={p.id} className="border border-slate-400 px-1 py-1.5 text-center">
                      <div className="text-[10px] font-normal text-slate-600">{p.time}</div>
                    </th>
                  ))}
                </tr>
                <tr className="bg-slate-200/70">
                  <th className="border border-slate-400 px-1.5 py-1">วัน / คาบ</th>
                  <th className="border border-slate-400 px-1 py-1 text-[10px]">หน้าเสาธง</th>
                  {PERIODS.map((p) => (
                    <th key={p.id} className="border border-slate-400 px-1 py-1 text-center">
                      {p.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS.map((d, dIdx) => (
                  <tr key={d.id} className="h-16">
                    <td className="border border-slate-400 px-2 py-1 font-semibold text-center bg-slate-50">
                      {d.name}
                    </td>
                    {dIdx === 0 && (
                      <td
                        rowSpan={DAYS.length}
                        className="border border-slate-400 px-1 py-2 text-center bg-slate-50 text-[10px] text-slate-600 align-middle"
                      >
                        <div className="font-medium leading-tight">กิจกรรมหน้าเสาธง</div>
                      </td>
                    )}
                    {PERIODS.map((p) => {
                      const list = cellMap.get(`${d.id}-${p.id}`) || [];
                      const wedAct = isWedActivitySlot(d.id, p.id);
                      const isLunchSlot = p.id === 4 || p.id === 5;
                      const isMovingThis = movingEntry && list.some((x) => x.id === movingEntry.id);

                      return (
                        <td
                          key={p.id}
                          onClick={() => {
                            if (movingEntry && !wedAct && list.length === 0) {
                              moveSlot(d.id, p.id);
                            }
                          }}
                          className={`border border-slate-400 p-1 align-middle text-center transition-colors ${
                            wedAct
                              ? 'bg-amber-50'
                              : isMovingThis
                                ? 'bg-indigo-200 ring-2 ring-indigo-600'
                                : movingEntry && list.length === 0
                                  ? 'bg-emerald-50/70 hover:bg-emerald-100 cursor-pointer'
                                  : isLunchSlot && list.length === 0
                                    ? 'bg-slate-50/60'
                                    : 'bg-white'
                          }`}
                        >
                          {list.map((e) => {
                            const gText = (e.groupIds || [])
                              .map((gid) => {
                                const g = groupMap.get(gid);
                                return g ? `${g.shortName}(${g.studentCount || 25})` : gid;
                              })
                              .join(', ');
                            const roomCode = roomMap.get(e.roomId)?.code || '';
                            const teacherName = teacherMap.get(e.teacherId)?.fullName || '';
                            const canMove = e.type !== 'activity';

                            return (
                              <div
                                key={e.id}
                                onClick={(ev) => {
                                  if (!canMove) return;
                                  ev.stopPropagation();
                                  setMovingEntry(isMovingThis ? null : e);
                                }}
                                title={
                                  canMove
                                    ? `${e.subjectCode} ${e.subjectName}\nคลิกเพื่อย้ายคาบ`
                                    : e.subjectName
                                }
                                className={`rounded p-1 leading-tight ${
                                  canMove ? 'cursor-pointer hover:bg-indigo-50' : ''
                                } ${
                                  e.type === 'activity'
                                    ? 'text-amber-900 font-semibold'
                                    : e.type === 'homeroom'
                                      ? 'bg-emerald-100 text-emerald-900'
                                      : 'bg-sky-50/80 text-slate-900'
                                }`}
                              >
                                <div className="font-bold text-[10px]">
                                  {e.type === 'activity'
                                    ? 'กิจกรรม'
                                    : e.type === 'homeroom'
                                      ? 'Home Room'
                                      : e.subjectCode}
                                </div>
                                {e.type !== 'activity' && (
                                  <>
                                    {roomCode && (
                                      <div className="text-[10px] text-indigo-700 font-medium">
                                        {roomCode}
                                      </div>
                                    )}
                                    {viewBy !== 'group' && gText && (
                                      <div className="text-[9.5px] text-slate-700 break-words">
                                        {gText}
                                      </div>
                                    )}
                                    {viewBy !== 'teacher' && teacherName && (
                                      <div className="text-[9.5px] text-slate-600 truncate">
                                        {teacherName}
                                      </div>
                                    )}
                                  </>
                                )}
                                {e.type === 'activity' && (
                                  <div className="text-[9px] font-normal">{e.subjectCode}</div>
                                )}
                              </div>
                            );
                          })}
                          {list.length === 0 && isLunchSlot && viewBy === 'group' && (
                            <span className="text-[9px] text-slate-400">พัก/ว่าง</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 4 Signatories Footer matching ตัวอย่างตารางสอน */}
          <div className="print-break-inside-avoid grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 text-center text-xs">
            {[
              {
                name: data.schoolSettings?.departmentHeadName,
                title: data.schoolSettings?.departmentHeadTitle || 'หัวหน้าแผนกวิชา',
              },
              {
                name: data.schoolSettings?.curriculumHeadName,
                title: data.schoolSettings?.curriculumHeadTitle || 'หัวหน้างานพัฒนาหลักสูตรฯ',
              },
              {
                name: data.schoolSettings?.deputyDirectorName,
                title: data.schoolSettings?.deputyDirectorTitle || 'รองผู้อำนวยการฝ่ายวิชาการ',
              },
              {
                name: data.schoolSettings?.directorName,
                title: data.schoolSettings?.directorTitle || 'ผู้อำนวยการ',
              },
            ].map((sig, idx) => (
              <div key={idx} className="space-y-1">
                <div className="pt-4">ลงชื่อ..........................................</div>
                <div className="font-medium">({sig.name || '..........................................'})</div>
                <div className="text-slate-600">{sig.title}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
