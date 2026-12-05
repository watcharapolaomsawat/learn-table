import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Save, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import { HARD_CONSTRAINTS } from '../constants/schedule';
import { computeTeacherHoursMap } from '../utils/scheduler';

export default function AssignmentManager({ data, activeTermId, onSaveDoc, onDeleteDoc }) {
  const [editing, setEditing] = useState(null);
  const [filterTeacher, setFilterTeacher] = useState('');
  const [saving, setSaving] = useState(false);

  const termAssignments = data.assignments.filter((a) => a.termId === activeTermId);
  const teacherHours = computeTeacherHoursMap(data.assignments, activeTermId);

  const subjectMap = new Map(data.subjects.map((s) => [s.id, s]));
  const teacherMap = new Map(data.teachers.map((t) => [t.id, t]));
  const groupMap = new Map(data.studentGroups.map((g) => [g.id, g]));
  const roomMap = new Map(data.rooms.map((r) => [r.id, r]));

  const filtered = termAssignments.filter((a) => !filterTeacher || a.teacherId === filterTeacher);

  const openNew = () => {
    const firstSubj = data.subjects[0];
    setEditing({
      isNew: true,
      form: {
        id: `asg-${Date.now()}`,
        termId: activeTermId,
        subjectId: firstSubj?.id || '',
        teacherId: data.teachers[0]?.id || '',
        groupIds: data.studentGroups[0] ? [data.studentGroups[0].id] : [],
        roomId: data.rooms[0]?.id || '',
        hoursPerWeek: firstSubj?.weeklyHours || 3,
      },
    });
  };

  const openEdit = (item) => {
    setEditing({ isNew: false, form: JSON.parse(JSON.stringify(item)) });
  };

  const toggleGroup = (gid) => {
    const cur = new Set(editing.form.groupIds || []);
    if (cur.has(gid)) cur.delete(gid);
    else cur.add(gid);
    setEditing({
      ...editing,
      form: { ...editing.form, groupIds: Array.from(cur) },
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editing.form.groupIds?.length) {
      alert('กรุณาเลือกอย่างน้อย 1 กลุ่มเรียน');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...editing.form,
        termId: activeTermId,
        hoursPerWeek: Number(editing.form.hoursPerWeek) || 1,
      };
      await onSaveDoc('teachingAssignments', payload.id, payload, editing.isNew);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">กำหนดภาระงานสอนประจำภาคเรียน</h2>
          <p className="text-sm text-slate-500">
            จับคู่ รายวิชา + ครูผู้สอน + กลุ่มเรียน (เลือกได้หลายกลุ่มสำหรับเรียนรวม) + ห้องเรียน
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium shadow-sm"
        >
          <Plus className="w-4 h-4" />
          เพิ่มภาระงานสอน
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
        {/* Main table */}
        <div className="xl:col-span-3 space-y-3">
          <div className="flex items-center gap-3">
            <select
              value={filterTeacher}
              onChange={(e) => setFilterTeacher(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
            >
              <option value="">ครูผู้สอนทั้งหมด ({termAssignments.length} รายการ)</option>
              {data.teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName} ({teacherHours.get(t.id) || 0} คาบ)
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">รายวิชา</th>
                  <th className="px-4 py-3">กลุ่มเรียน</th>
                  <th className="px-4 py-3">ครูผู้สอน</th>
                  <th className="px-4 py-3">ห้อง</th>
                  <th className="px-4 py-3 text-center">คาบ/สัปดาห์</th>
                  <th className="px-4 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((a) => {
                  const subj = subjectMap.get(a.subjectId);
                  const teacher = teacherMap.get(a.teacherId);
                  const room = roomMap.get(a.roomId);
                  return (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs text-slate-500">{subj?.code || a.subjectId}</div>
                        <div className="font-medium text-slate-900">{subj?.name || '-'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {(a.groupIds || []).map((gid) => (
                            <span
                              key={gid}
                              className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-medium"
                            >
                              {groupMap.get(gid)?.shortName || gid}
                            </span>
                          ))}
                          {(a.groupIds || []).length > 1 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                              เรียนรวม
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">
                        {teacher?.fullName || a.teacherId}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{room?.code || '-'}</td>
                      <td className="px-4 py-3 text-center font-semibold text-indigo-700">
                        {a.hoursPerWeek}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                        <button
                          onClick={() => openEdit(a)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onDeleteDoc('teachingAssignments', a.id)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan="6" className="px-4 py-8 text-center text-slate-500">
                      ยังไม่มีรายการภาระงานสอน
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Teacher hours live sidebar */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm h-fit space-y-3">
          <h3 className="font-semibold text-sm text-slate-900">
            สรุปคาบสอนครู (เกณฑ์ {HARD_CONSTRAINTS.MIN_TEACHER_HOURS}–{HARD_CONSTRAINTS.MAX_TEACHER_HOURS})
          </h3>
          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
            {data.teachers.map((t) => {
              const h = teacherHours.get(t.id) || 0;
              const ok =
                h >= HARD_CONSTRAINTS.MIN_TEACHER_HOURS && h <= HARD_CONSTRAINTS.MAX_TEACHER_HOURS;
              return (
                <div
                  key={t.id}
                  onClick={() => setFilterTeacher(filterTeacher === t.id ? '' : t.id)}
                  className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                    filterTeacher === t.id
                      ? 'border-indigo-500 bg-indigo-50'
                      : ok
                        ? 'border-slate-200 hover:bg-slate-50'
                        : 'border-amber-300 bg-amber-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 truncate">{t.fullName}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                        ok ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      {h}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-bold text-lg text-slate-900">
                {editing.isNew ? 'เพิ่มภาระงานสอน' : 'แก้ไขภาระงานสอน'}
              </h3>
              <button
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รายวิชา *</label>
                <select
                  required
                  value={editing.form.subjectId}
                  onChange={(e) => {
                    const subj = subjectMap.get(e.target.value);
                    setEditing({
                      ...editing,
                      form: {
                        ...editing.form,
                        subjectId: e.target.value,
                        hoursPerWeek: subj?.weeklyHours || editing.form.hoursPerWeek,
                      },
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                >
                  {data.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name} ({s.weeklyHours} ชม.)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ครูผู้สอน *</label>
                  <select
                    required
                    value={editing.form.teacherId}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        form: { ...editing.form, teacherId: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    {data.teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ห้องเรียนแนะนำ</label>
                  <select
                    value={editing.form.roomId || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, form: { ...editing.form, roomId: e.target.value } })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="">-- อัตโนมัติ --</option>
                    {data.rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} — {r.name} (จุ {r.capacity})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  จำนวนคาบสอนต่อสัปดาห์ *
                </label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  required
                  value={editing.form.hoursPerWeek}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      form: { ...editing.form, hoursPerWeek: Number(e.target.value) || 1 },
                    })
                  }
                  className="w-32 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  กลุ่มเรียน (เลือกได้มากกว่า 1 กลุ่มหากเรียนรวมในคาบเดียวกัน) *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-3 border border-slate-200 rounded-xl bg-slate-50">
                  {data.studentGroups.map((g) => {
                    const checked = (editing.form.groupIds || []).includes(g.id);
                    return (
                      <label
                        key={g.id}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer ${
                          checked
                            ? 'bg-indigo-50 border-indigo-400 text-indigo-900 font-semibold'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleGroup(g.id)}
                          className="rounded text-indigo-600"
                        />
                        <span>{g.shortName}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'กำลังบันทึก...' : 'บันทึก'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
