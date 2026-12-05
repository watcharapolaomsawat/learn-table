import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCiMxKIsaZZpV223ZFaoaZUcbP6zM_XU0E',
  authDomain: 'learn-table-83d4c.firebaseapp.com',
  projectId: 'learn-table-83d4c',
  storageBucket: 'learn-table-83d4c.firebasestorage.app',
  messagingSenderId: '832285467858',
  appId: '1:832285467858:web:119250c949a568f506f90b',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

export const COLLECTIONS = {
  SCHOOL_SETTINGS: 'schoolSettings',
  TERMS: 'terms',
  DEPARTMENTS: 'departments',
  TEACHERS: 'teachers',
  ROOMS: 'rooms',
  STUDENT_GROUPS: 'studentGroups',
  SUBJECTS: 'subjects',
  ASSIGNMENTS: 'teachingAssignments',
  TIMETABLES: 'timetables',
};

export async function fetchCollection(collectionName) {
  const snap = await getDocs(collection(db, collectionName));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function fetchAllAppData() {
  const [
    schoolSettingsList,
    terms,
    departments,
    teachers,
    rooms,
    studentGroups,
    subjects,
    assignments,
    timetables,
  ] = await Promise.all([
    fetchCollection(COLLECTIONS.SCHOOL_SETTINGS),
    fetchCollection(COLLECTIONS.TERMS),
    fetchCollection(COLLECTIONS.DEPARTMENTS),
    fetchCollection(COLLECTIONS.TEACHERS),
    fetchCollection(COLLECTIONS.ROOMS),
    fetchCollection(COLLECTIONS.STUDENT_GROUPS),
    fetchCollection(COLLECTIONS.SUBJECTS),
    fetchCollection(COLLECTIONS.ASSIGNMENTS),
    fetchCollection(COLLECTIONS.TIMETABLES),
  ]);

  return {
    schoolSettings: schoolSettingsList.find((s) => s.id === 'default') || schoolSettingsList[0] || null,
    terms,
    departments,
    teachers,
    rooms,
    studentGroups,
    subjects,
    assignments,
    timetables,
  };
}

export async function saveDocument(collectionName, id, data) {
  const ref = doc(db, collectionName, id);
  const payload = { ...data, updatedAt: new Date().toISOString() };
  await setDoc(ref, payload, { merge: true });
  return { id, ...payload };
}

export async function removeDocument(collectionName, id) {
  await deleteDoc(doc(db, collectionName, id));
}

export async function getTimetableDoc(termId) {
  const snap = await getDoc(doc(db, COLLECTIONS.TIMETABLES, termId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/**
 * Seed or reset initial workbook data into Firestore in batches.
 */
export async function seedWorkbookToFirestore(seedPayload, { clearExisting = false } = {}) {
  const collectionMap = [
    [COLLECTIONS.SCHOOL_SETTINGS, [seedPayload.schoolSettings]],
    [COLLECTIONS.TERMS, seedPayload.terms],
    [COLLECTIONS.DEPARTMENTS, seedPayload.departments],
    [COLLECTIONS.TEACHERS, seedPayload.teachers],
    [COLLECTIONS.ROOMS, seedPayload.rooms],
    [COLLECTIONS.STUDENT_GROUPS, seedPayload.studentGroups],
    [COLLECTIONS.SUBJECTS, seedPayload.subjects],
    [COLLECTIONS.ASSIGNMENTS, seedPayload.assignments],
  ];

  const ops = [];

  if (clearExisting) {
    for (const colName of Object.values(COLLECTIONS)) {
      const snap = await getDocs(collection(db, colName));
      snap.docs.forEach((d) => {
        ops.push({ type: 'delete', ref: d.ref });
      });
    }
  }

  const now = new Date().toISOString();
  for (const [colName, items] of collectionMap) {
    for (const item of items) {
      if (!item || !item.id) continue;
      const { id, ...rest } = item;
      ops.push({
        type: 'set',
        ref: doc(db, colName, id),
        data: { ...rest, updatedAt: now },
      });
    }
  }

  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      if (op.type === 'delete') {
        batch.delete(op.ref);
      } else {
        batch.set(op.ref, op.data, { merge: true });
      }
    }
    await batch.commit();
  }
}
