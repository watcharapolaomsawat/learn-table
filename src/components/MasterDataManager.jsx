import React, { useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Save,
  X,
  Search,
  Clock,
  Home,
} from 'lucide-react';
import {
  DAYS,
  PERIODS,
  ROOM_TYPES,
  SPLIT_MODES,
  isWedActivitySlot,
  slotKey,
} from '../constants/schedule';

const TABS = [
  { id: 'teachers', label: 'ข้อมูลครู' },
  { id: 'subjects', label: 'ข้อมูลรายวิชา' },
  { id: 'studentGroups', label: 'ข้อมูลกลุ่มเรียน' },
  { id: 'rooms', label: 'ข้อมูลห้องเรียน' },
  { id: 'departments', label: 'ข้อมูลแผนกวิชา' },
  { id: 'terms', label: 'ข้อมูลภาคเรียน' },
  { id: 'schoolSettings', label: 'ข้อมูลสถานศึกษา' },
];

export default function MasterDataManager({ data, onSaveDoc, onDeleteDoc }) {
  const [activeTab, setActiveTab] = useState('teachers');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  // School settings local state
  const [schoolForm, setSchoolForm] = useState(
    data.schoolSettings || {
      id: 'default',
      schoolName: 'วิทยาลัยเทคนิคระยอง',
      departmentHeadName: '',
      departmentHeadTitle: 'หัวหน้าแผนกวิชา',
      curriculumHeadName: '',
      curriculumHeadTitle: 'หัวหน้างานพัฒนาหลักสูตรฯ',
      deputyDirectorName: '',
      deputyDirectorTitle: 'รองผู้อำนวยการฝ่ายวิชาการ',
      directorName: '',
      directorTitle: 'ผู้อำนวยการ',
    }
  );
  const [schoolSavedMsg, setSchoolSavedMsg] = useState('');

  React.useEffect(() => {
    if (data.schoolSettings) {
      setSchoolForm(data.schoolSettings);
    }
  }, [data.schoolSettings]);

  const openNew = () => {
    if (activeTab === 'teachers') {
      setEditing({
        isNew: true,
        col: 'teachers',
        form: {
          id: '',
          code: '',
          fullName: '',
          degree: '',
          position: '',
          departmentId: data.departments[0]?.id || '901',
          unavailableSlots: [],
          homeroomPref: {
            enabled: false,
            day: 1,
            period: 1,
            groupId: data.studentGroups[0]?.id || '',
          },
        },
      });
    } else if (activeTab === 'subjects') {
      setEditing({
        isNew: true,
        col: 'subjects',
        form: {
          id: '',
          code: '',
          name: '',
          theoryHours: 1,
          practiceHours: 2,
          credits: 2,
          weeklyHours: 3,
          preferredRoomType: 'lab',
          splitMode: 'auto',
        },
      });
    } else if (activeTab === 'studentGroups') {
      setEditing({
        isNew: true,
        col: 'studentGroups',
        form: {
          id: '',
          code: '',
          name: '',
          shortName: '',
          level: 'ปวช.',
          yearLevel: 1,
          studentCount: 25,
          departmentId: data.departments[0]?.id || '901',
        },
      });
    } else if (activeTab === 'rooms') {
      setEditing({
        isNew: true,
        col: 'rooms',
        form: {
          id: '',
          code: '',
          name: '',
          roomType: 'lab',
          capacity: 45,
        },
      });
    } else if (activeTab === 'departments') {
      setEditing({
        isNew: true,
        col: 'departments',
        form: { id: '', code: '', name: '' },
      });
    } else if (activeTab === 'terms') {
      setEditing({
        isNew: true,
        col: 'terms',
        form: { id: '', term: '1', academicYear: '2569', label: '1/2569', isActive: false },
      });
    }
  };

  const openEdit = (col, item) => {
    const cloned = JSON.parse(JSON.stringify(item));
    if (col === 'teachers') {
      cloned.unavailableSlots = cloned.unavailableSlots || [];
      cloned.homeroomPref = cloned.homeroomPref || {
        enabled: false,
        day: 1,
        period: 1,
        groupId: data.studentGroups[0]?.id || '',
      };
    }
    setEditing({ isNew: false, col, form: cloned });
  };

  const handleSaveModal = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const { col, form, isNew } = editing;
      let id = form.id?.trim();
      const payload = { ...form };

      if (col === 'terms') {
        const term = String(payload.term).trim();
        const year = String(payload.academicYear).trim();
        id = id || `${year}-${term}`;
        payload.label = `${term}/${year}`;
      } else {
        id = id || String(payload.code || Date.now()).trim();
      }
      payload.id = id;
      if (col === 'subjects') {
        payload.theoryHours = Number(payload.theoryHours) || 0;
        payload.practiceHours = Number(payload.practiceHours) || 0;
        payload.credits = Number(payload.credits) || 0;
        payload.weeklyHours = Number(payload.weeklyHours) || 0;
      }
      if (col === 'studentGroups') {
        payload.yearLevel = Number(payload.yearLevel) || 1;
        payload.studentCount = Number(payload.studentCount) || 25;
      }
      if (col === 'rooms') {
        payload.capacity = Number(payload.capacity) || 40;
      }

      await onSaveDoc(col, id, payload, isNew);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSchool = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSchoolSavedMsg('');
    try {
      await onSaveDoc('schoolSettings', 'default', { ...schoolForm, id: 'default' });
      setSchoolSavedMsg('บันทึกข้อมูลสถานศึกษาเรียบร้อยแล้ว');
    } finally {
      setSaving(false);
    }
  };

  const toggleUnavailable = (day, period) => {
    if (!editing || editing.col !== 'teachers') return;
    const key = slotKey(day, period);
    const cur = new Set(editing.form.unavailableSlots || []);
    if (cur.has(key)) cur.delete(key);
    else cur.add(key);
    setEditing({
      ...editing,
      form: { ...editing.form, unavailableSlots: Array.from(cur) },
    });
  };

  const q = search.trim().toLowerCase();
  const filterItems = (items) => {
    if (!q) return items;
    return items.filter((item) => JSON.stringify(item).toLowerCase().includes(q));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">จัดการข้อมูลพื้นฐาน (CRUD)</h2>
          <p className="text-sm text-slate-500">
            เพิ่ม แก้ไข ลบ ข้อมูลครู รายวิชา กลุ่มเรียน ห้องเรียน แผนกวิชา ภาคเรียน และสถานศึกษา
          </p>
        </div>
        {activeTab !== 'schoolSettings' && (
          <button
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium shadow-sm"
          >
            <Plus className="w-4 h-4" />
            เพิ่มข้อมูลใหม่
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              setSearch('');
            }}
            className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search bar */}
      {activeTab !== 'schoolSettings' && (
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหารหัส หรือชื่อ..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      )}

      {/* Tab Content */}
      {activeTab === 'schoolSettings' ? (
        <form
          onSubmit={handleSaveSchool}
          className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5 max-w-3xl"
        >
          <h3 className="font-semibold text-lg text-slate-900">
            ข้อมูลชื่อสถานศึกษาและผู้ลงนามท้ายตารางสอน
          </h3>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">ชื่อสถานศึกษา</label>
            <input
              type="text"
              required
              value={schoolForm.schoolName || ''}
              onChange={(e) => setSchoolForm({ ...schoolForm, schoolName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                ผู้ลงนาม 1 (ชื่อ-สกุล)
              </label>
              <input
                type="text"
                value={schoolForm.departmentHeadName || ''}
                onChange={(e) =>
                  setSchoolForm({ ...schoolForm, departmentHeadName: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">ตำแหน่ง 1</label>
              <input
                type="text"
                value={schoolForm.departmentHeadTitle || ''}
                onChange={(e) =>
                  setSchoolForm({ ...schoolForm, departmentHeadTitle: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                ผู้ลงนาม 2 (ชื่อ-สกุล)
              </label>
              <input
                type="text"
                value={schoolForm.curriculumHeadName || ''}
                onChange={(e) =>
                  setSchoolForm({ ...schoolForm, curriculumHeadName: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">ตำแหน่ง 2</label>
              <input
                type="text"
                value={schoolForm.curriculumHeadTitle || ''}
                onChange={(e) =>
                  setSchoolForm({ ...schoolForm, curriculumHeadTitle: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                ผู้ลงนาม 3 (ชื่อ-สกุล)
              </label>
              <input
                type="text"
                value={schoolForm.deputyDirectorName || ''}
                onChange={(e) =>
                  setSchoolForm({ ...schoolForm, deputyDirectorName: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">ตำแหน่ง 3</label>
              <input
                type="text"
                value={schoolForm.deputyDirectorTitle || ''}
                onChange={(e) =>
                  setSchoolForm({ ...schoolForm, deputyDirectorTitle: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                ผู้ลงนาม 4 (ชื่อ-สกุล)
              </label>
              <input
                type="text"
                value={schoolForm.directorName || ''}
                onChange={(e) => setSchoolForm({ ...schoolForm, directorName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">ตำแหน่ง 4</label>
              <input
                type="text"
                value={schoolForm.directorTitle || ''}
                onChange={(e) => setSchoolForm({ ...schoolForm, directorTitle: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
            >
              <Save className="w-4 h-4" />
              {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูลสถานศึกษา'}
            </button>
            {schoolSavedMsg && <span className="text-sm text-emerald-600">{schoolSavedMsg}</span>}
          </div>
        </form>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          {activeTab === 'teachers' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">รหัส</th>
                  <th className="px-4 py-3">ชื่อ-สกุล</th>
                  <th className="px-4 py-3">วุฒิการศึกษา / ตำแหน่ง</th>
                  <th className="px-4 py-3">เงื่อนไขรอง (Soft)</th>
                  <th className="px-4 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filterItems(data.teachers).map((t) => {
                  const hrGroup = data.studentGroups.find((g) => g.id === t.homeroomPref?.groupId);
                  return (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs">{t.code}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{t.fullName}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{t.degree || '-'}</div>
                        {t.position && <div className="text-indigo-600 mt-0.5">{t.position}</div>}
                      </td>
                      <td className="px-4 py-3 text-xs space-y-1">
                        <div className="flex items-center gap-1 text-slate-600">
                          <Clock className="w-3.5 h-3.5 text-amber-500" />
                          ไม่สะดวกสอน: {t.unavailableSlots?.length || 0} คาบ
                        </div>
                        {t.homeroomPref?.enabled && (
                          <div className="flex items-center gap-1 text-emerald-700">
                            <Home className="w-3.5 h-3.5" />
                            Home Room: {DAYS[Number(t.homeroomPref.day) - 1]?.shortName} คาบ{' '}
                            {t.homeroomPref.period} ({hrGroup?.shortName || t.homeroomPref.groupId})
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                        <button
                          onClick={() => openEdit('teachers', t)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onDeleteDoc('teachers', t.id)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {activeTab === 'subjects' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">รหัสวิชา</th>
                  <th className="px-4 py-3">ชื่อรายวิชา</th>
                  <th className="px-4 py-3">ท-ป-น (ชม.)</th>
                  <th className="px-4 py-3">ห้อง / แบ่งคาบ</th>
                  <th className="px-4 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filterItems(data.subjects).map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs">{s.code}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{s.name}</td>
                    <td className="px-4 py-3 text-xs">
                      {s.theoryHours}-{s.practiceHours}-{s.credits}{' '}
                      <span className="font-semibold text-indigo-700">({s.weeklyHours} ชม.)</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>
                        {ROOM_TYPES.find((r) => r.id === s.preferredRoomType)?.label ||
                          s.preferredRoomType}
                      </div>
                      <div className="text-slate-400">
                        {SPLIT_MODES.find((m) => m.id === s.splitMode)?.label || s.splitMode}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                      <button
                        onClick={() => openEdit('subjects', s)}
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onDeleteDoc('subjects', s.id)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'studentGroups' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">รหัสกลุ่มเรียน</th>
                  <th className="px-4 py-3">ชื่อกลุ่มเรียน</th>
                  <th className="px-4 py-3">ชื่อย่อ</th>
                  <th className="px-4 py-3">ระดับ / จำนวนผู้เรียน</th>
                  <th className="px-4 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filterItems(data.studentGroups).map((g) => (
                  <tr key={g.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs">{g.code}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{g.name}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-semibold">
                        {g.shortName}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {g.level} ชั้นปี {g.yearLevel} • {g.studentCount || 25} คน
                    </td>
                    <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                      <button
                        onClick={() => openEdit('studentGroups', g)}
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onDeleteDoc('studentGroups', g.id)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'rooms' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">รหัสห้อง</th>
                  <th className="px-4 py-3">ชื่อห้องเรียน</th>
                  <th className="px-4 py-3">ประเภท</th>
                  <th className="px-4 py-3">ความจุ (คน)</th>
                  <th className="px-4 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filterItems(data.rooms).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs">{r.code}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{r.name}</td>
                    <td className="px-4 py-3 text-xs">
                      {ROOM_TYPES.find((t) => t.id === r.roomType)?.label || r.roomType}
                    </td>
                    <td className="px-4 py-3 text-xs">{r.capacity} ที่นั่ง</td>
                    <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                      <button
                        onClick={() => openEdit('rooms', r)}
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onDeleteDoc('rooms', r.id)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'departments' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">รหัสแผนกวิชา</th>
                  <th className="px-4 py-3">ชื่อแผนกวิชา</th>
                  <th className="px-4 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filterItems(data.departments).map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs">{d.code}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{d.name}</td>
                    <td className="px-4 py-3 text-right space-x-1">
                      <button
                        onClick={() => openEdit('departments', d)}
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onDeleteDoc('departments', d.id)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'terms' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">ภาคเรียนที่</th>
                  <th className="px-4 py-3">ปีการศึกษา</th>
                  <th className="px-4 py-3">ป้ายแสดงผล</th>
                  <th className="px-4 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filterItems(data.terms).map((tm) => (
                  <tr key={tm.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">{tm.term}</td>
                    <td className="px-4 py-3">{tm.academicYear}</td>
                    <td className="px-4 py-3 font-medium">{tm.label || `${tm.term}/${tm.academicYear}`}</td>
                    <td className="px-4 py-3 text-right space-x-1">
                      <button
                        onClick={() => openEdit('terms', tm)}
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onDeleteDoc('terms', tm.id)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Modal Editor */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
              <h3 className="font-bold text-lg text-slate-900">
                {editing.isNew ? 'เพิ่มข้อมูลใหม่' : 'แก้ไขข้อมูล'}
              </h3>
              <button
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="p-6 space-y-4">
              {editing.col === 'teachers' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">รหัสครู *</label>
                      <input
                        required
                        disabled={!editing.isNew}
                        value={editing.form.code}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            form: { ...editing.form, code: e.target.value, id: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ชื่อ-สกุล *
                      </label>
                      <input
                        required
                        value={editing.form.fullName}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            form: { ...editing.form, fullName: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        วุฒิการศึกษา
                      </label>
                      <input
                        value={editing.form.degree}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            form: { ...editing.form, degree: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ตำแหน่งพิเศษ (ถ้ามี)
                      </label>
                      <input
                        value={editing.form.position}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            form: { ...editing.form, position: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>

                  {/* Soft Constraint: Homeroom */}
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-emerald-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!editing.form.homeroomPref?.enabled}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            form: {
                              ...editing.form,
                              homeroomPref: {
                                ...editing.form.homeroomPref,
                                enabled: e.target.checked,
                              },
                            },
                          })
                        }
                        className="rounded text-emerald-600"
                      />
                      กำหนดคาบ Home Room (Soft Constraint: 1 คาบ/สัปดาห์)
                    </label>
                    {editing.form.homeroomPref?.enabled && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">กลุ่มเรียนที่ปรึกษา</label>
                          <select
                            value={editing.form.homeroomPref.groupId || ''}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                form: {
                                  ...editing.form,
                                  homeroomPref: {
                                    ...editing.form.homeroomPref,
                                    groupId: e.target.value,
                                  },
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
                          >
                            <option value="">-- เลือกกลุ่ม --</option>
                            {data.studentGroups.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.shortName} ({g.name})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">วัน</label>
                          <select
                            value={editing.form.homeroomPref.day || 1}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                form: {
                                  ...editing.form,
                                  homeroomPref: {
                                    ...editing.form.homeroomPref,
                                    day: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
                          >
                            {DAYS.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">คาบที่</label>
                          <select
                            value={editing.form.homeroomPref.period || 1}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                form: {
                                  ...editing.form,
                                  homeroomPref: {
                                    ...editing.form.homeroomPref,
                                    period: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
                          >
                            {PERIODS.map((p) => (
                              <option key={p.id} value={p.id}>
                                คาบ {p.label} ({p.time})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Soft Constraint: Unavailable Slots */}
                  <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2">
                    <div className="text-sm font-semibold text-amber-900">
                      วันและคาบที่ต้องการไม่สอน (Soft Constraint — คลิกเพื่อเลือก/ยกเลิก)
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px] border-collapse bg-white rounded">
                        <thead>
                          <tr>
                            <th className="border p-1.5 bg-slate-100">วัน / คาบ</th>
                            {PERIODS.map((p) => (
                              <th key={p.id} className="border p-1 bg-slate-100 text-center">
                                {p.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {DAYS.map((d) => (
                            <tr key={d.id}>
                              <td className="border p-1.5 font-medium whitespace-nowrap">
                                {d.shortName}
                              </td>
                              {PERIODS.map((p) => {
                                const wedAct = isWedActivitySlot(d.id, p.id);
                                const blocked = (editing.form.unavailableSlots || []).includes(
                                  slotKey(d.id, p.id)
                                );
                                return (
                                  <td key={p.id} className="border p-0.5 text-center">
                                    <button
                                      type="button"
                                      disabled={wedAct}
                                      onClick={() => toggleUnavailable(d.id, p.id)}
                                      className={`w-full h-7 rounded text-[10px] font-medium ${
                                        wedAct
                                          ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                          : blocked
                                            ? 'bg-red-500 text-white'
                                            : 'hover:bg-slate-100 text-slate-500'
                                      }`}
                                    >
                                      {wedAct ? 'กิจ' : blocked ? 'งด' : 'ว่าง'}
                                    </button>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}

              {editing.col === 'subjects' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">รหัสวิชา *</label>
                    <input
                      required
                      disabled={!editing.isNew}
                      value={editing.form.code}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          form: { ...editing.form, code: e.target.value, id: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อรายวิชา *</label>
                    <input
                      required
                      value={editing.form.name}
                      onChange={(e) =>
                        setEditing({ ...editing, form: { ...editing.form, name: e.target.value } })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-2 sm:col-span-2">
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">ท.</label>
                      <input
                        type="number"
                        min="0"
                        value={editing.form.theoryHours}
                        onChange={(e) => {
                          const th = Number(e.target.value) || 0;
                          setEditing({
                            ...editing,
                            form: {
                              ...editing.form,
                              theoryHours: th,
                              weeklyHours: th + (Number(editing.form.practiceHours) || 0),
                            },
                          });
                        }}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">ป.</label>
                      <input
                        type="number"
                        min="0"
                        value={editing.form.practiceHours}
                        onChange={(e) => {
                          const pr = Number(e.target.value) || 0;
                          setEditing({
                            ...editing,
                            form: {
                              ...editing.form,
                              practiceHours: pr,
                              weeklyHours: (Number(editing.form.theoryHours) || 0) + pr,
                            },
                          });
                        }}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">น.</label>
                      <input
                        type="number"
                        min="0"
                        value={editing.form.credits}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            form: { ...editing.form, credits: Number(e.target.value) || 0 },
                          })
                        }
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">ชม.สอน/สัปดาห์</label>
                      <input
                        type="number"
                        min="1"
                        value={editing.form.weeklyHours}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            form: { ...editing.form, weeklyHours: Number(e.target.value) || 1 },
                          })
                        }
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm font-semibold"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ประเภทห้องที่ต้องการ
                    </label>
                    <select
                      value={editing.form.preferredRoomType}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          form: { ...editing.form, preferredRoomType: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    >
                      {ROOM_TYPES.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      รูปแบบการแบ่งคาบในสัปดาห์
                    </label>
                    <select
                      value={editing.form.splitMode}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          form: { ...editing.form, splitMode: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    >
                      {SPLIT_MODES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {editing.col === 'studentGroups' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      รหัสกลุ่มเรียน *
                    </label>
                    <input
                      required
                      disabled={!editing.isNew}
                      value={editing.form.code}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          form: { ...editing.form, code: e.target.value, id: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ชื่อย่อ (เช่น IT.1/1, สIT.1/1) *
                    </label>
                    <input
                      required
                      value={editing.form.shortName}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          form: { ...editing.form, shortName: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ชื่อกลุ่มเรียนเต็ม *
                    </label>
                    <input
                      required
                      value={editing.form.name}
                      onChange={(e) =>
                        setEditing({ ...editing, form: { ...editing.form, name: e.target.value } })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ระดับ</label>
                    <select
                      value={editing.form.level}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          form: { ...editing.form, level: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    >
                      <option value="ปวช.">ปวช.</option>
                      <option value="ปวส.">ปวส.</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      จำนวนนักศึกษา (คน)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={editing.form.studentCount}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          form: { ...editing.form, studentCount: Number(e.target.value) || 25 },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
              )}

              {editing.col === 'rooms' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      รหัสห้องเรียน *
                    </label>
                    <input
                      required
                      disabled={!editing.isNew}
                      value={editing.form.code}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          form: { ...editing.form, code: e.target.value, id: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ชื่อห้องเรียน *
                    </label>
                    <input
                      required
                      value={editing.form.name}
                      onChange={(e) =>
                        setEditing({ ...editing, form: { ...editing.form, name: e.target.value } })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ประเภทห้อง</label>
                    <select
                      value={editing.form.roomType}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          form: { ...editing.form, roomType: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    >
                      {ROOM_TYPES.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ความจุ (ที่นั่ง)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={editing.form.capacity}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          form: { ...editing.form, capacity: Number(e.target.value) || 40 },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
              )}

              {editing.col === 'departments' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      รหัสแผนกวิชา *
                    </label>
                    <input
                      required
                      disabled={!editing.isNew}
                      value={editing.form.code}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          form: { ...editing.form, code: e.target.value, id: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ชื่อแผนกวิชา *
                    </label>
                    <input
                      required
                      value={editing.form.name}
                      onChange={(e) =>
                        setEditing({ ...editing, form: { ...editing.form, name: e.target.value } })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
              )}

              {editing.col === 'terms' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ภาคเรียนที่ *
                    </label>
                    <input
                      required
                      value={editing.form.term}
                      onChange={(e) =>
                        setEditing({ ...editing, form: { ...editing.form, term: e.target.value } })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ปีการศึกษา *
                    </label>
                    <input
                      required
                      value={editing.form.academicYear}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          form: { ...editing.form, academicYear: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 hover:bg-slate-50"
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
