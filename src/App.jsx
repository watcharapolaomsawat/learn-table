import React, { useCallback, useEffect, useState } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import MasterDataManager from './components/MasterDataManager';
import AssignmentManager from './components/AssignmentManager';
import SchedulerPanel from './components/SchedulerPanel';
import TimetableView from './components/TimetableView';
import {
  COLLECTIONS,
  fetchAllAppData,
  removeDocument,
  saveDocument,
  seedWorkbookToFirestore,
} from './firebase';
import { INITIAL_SEED_DATA } from './data/seedData';

const EMPTY_DATA = {
  schoolSettings: null,
  terms: [],
  departments: [],
  teachers: [],
  rooms: [],
  studentGroups: [],
  subjects: [],
  assignments: [],
  timetables: [],
};

export default function App() {
  const [data, setData] = useState(EMPTY_DATA);
  const [activePage, setActivePage] = useState('dashboard');
  const [activeTermId, setActiveTermId] = useState('');
  const [loading, setLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const loadData = useCallback(async () => {
    setIsSyncing(true);
    setErrorMsg('');
    try {
      const res = await fetchAllAppData();
      setData(res);
      setActiveTermId((prev) => {
        if (prev && res.terms.some((t) => t.id === prev)) return prev;
        return res.terms.find((t) => t.isActive)?.id || res.terms[0]?.id || '2569-2';
      });
    } catch (err) {
      setErrorMsg(`ไม่สามารถเชื่อมต่อ Firebase Firestore ได้: ${err.message}`);
    } finally {
      setLoading(false);
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const colStateKeyMap = {
    [COLLECTIONS.SCHOOL_SETTINGS]: 'schoolSettings',
    [COLLECTIONS.TERMS]: 'terms',
    [COLLECTIONS.DEPARTMENTS]: 'departments',
    [COLLECTIONS.TEACHERS]: 'teachers',
    [COLLECTIONS.ROOMS]: 'rooms',
    [COLLECTIONS.STUDENT_GROUPS]: 'studentGroups',
    [COLLECTIONS.SUBJECTS]: 'subjects',
    [COLLECTIONS.ASSIGNMENTS]: 'assignments',
    [COLLECTIONS.TIMETABLES]: 'timetables',
  };

  const handleSaveDoc = async (colName, id, payload) => {
    const saved = await saveDocument(colName, id, payload);
    const stateKey = colStateKeyMap[colName];
    if (!stateKey) return;

    setData((prev) => {
      if (stateKey === 'schoolSettings') {
        return { ...prev, schoolSettings: saved };
      }
      const list = prev[stateKey] || [];
      const exists = list.some((item) => item.id === saved.id);
      return {
        ...prev,
        [stateKey]: exists
          ? list.map((item) => (item.id === saved.id ? saved : item))
          : [...list, saved],
      };
    });
  };

  const handleDeleteDoc = async (colName, id) => {
    if (!window.confirm('ยืนยันการลบข้อมูลรายการนี้?')) return;
    await removeDocument(colName, id);
    const stateKey = colStateKeyMap[colName];
    if (!stateKey) return;
    setData((prev) => ({
      ...prev,
      [stateKey]: (prev[stateKey] || []).filter((item) => item.id !== id),
    }));
  };

  const handleSeedDefault = async () => {
    await seedWorkbookToFirestore(INITIAL_SEED_DATA, { clearExisting: false });
    await loadData();
  };

  const handleImportWorkbook = async (parsed) => {
    const payload = {
      schoolSettings: {
        ...(data.schoolSettings || INITIAL_SEED_DATA.schoolSettings),
        id: 'default',
        schoolName: parsed.schoolName || 'วิทยาลัยเทคนิคระยอง',
      },
      departments: parsed.departments.length ? parsed.departments : INITIAL_SEED_DATA.departments,
      terms: parsed.terms.length ? parsed.terms : INITIAL_SEED_DATA.terms,
      teachers: parsed.teachers,
      rooms: data.rooms.length ? data.rooms : INITIAL_SEED_DATA.rooms,
      studentGroups: parsed.studentGroups,
      subjects: parsed.subjects,
      assignments: parsed.assignments,
    };
    await seedWorkbookToFirestore(payload, { clearExisting: false });
    await loadData();
  };

  const handleSaveTimetable = async (termId, timetablePayload) => {
    await handleSaveDoc(COLLECTIONS.TIMETABLES, termId, timetablePayload);
  };

  const activeTimetable = data.timetables.find((t) => t.id === activeTermId) || null;

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        terms={data.terms}
        activeTermId={activeTermId}
        onSelectTerm={setActiveTermId}
        schoolName={data.schoolSettings?.schoolName}
        isSyncing={isSyncing}
        onRefresh={loadData}
      />

      <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-x-hidden">
        {errorMsg && (
          <div className="no-print mb-5 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center h-64 text-slate-500 text-sm">
            กำลังโหลดข้อมูลจาก Firebase Firestore...
          </div>
        ) : (
          <>
            {activePage === 'dashboard' && (
              <Dashboard
                data={data}
                activeTermId={activeTermId}
                onSeedDefault={handleSeedDefault}
                onImportWorkbook={handleImportWorkbook}
                onNavigate={setActivePage}
                timetable={activeTimetable}
              />
            )}

            {activePage === 'master' && (
              <MasterDataManager
                data={data}
                onSaveDoc={handleSaveDoc}
                onDeleteDoc={handleDeleteDoc}
              />
            )}

            {activePage === 'assignments' && (
              <AssignmentManager
                data={data}
                activeTermId={activeTermId}
                onSaveDoc={handleSaveDoc}
                onDeleteDoc={handleDeleteDoc}
              />
            )}

            {activePage === 'scheduler' && (
              <SchedulerPanel
                data={data}
                activeTermId={activeTermId}
                timetable={activeTimetable}
                onSaveTimetable={handleSaveTimetable}
                onNavigate={setActivePage}
              />
            )}

            {activePage === 'timetable' && (
              <TimetableView
                data={data}
                activeTermId={activeTermId}
                timetable={activeTimetable}
                onSaveTimetable={handleSaveTimetable}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
