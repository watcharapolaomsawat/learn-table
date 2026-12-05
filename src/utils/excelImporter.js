import * as XLSX from 'xlsx';

/**
 * Normalize string safely.
 */
function str(val) {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\*/g, '').trim();
}

function num(val, fallback = 0) {
  const n = Number(str(val));
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Parse Learn Table Excel workbook into structured entities matching Firestore schema.
 */
export function parseLearnTableWorkbook(arrayBuffer) {
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const warnings = [];

  const getRows = (sheetName) => {
    const ws = workbook.Sheets[sheetName];
    if (!ws) return [];
    return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  };

  // 1. Departments
  const deptRows = getRows('แผนกวิชา');
  const departments = [];
  for (let i = 1; i < deptRows.length; i++) {
    const code = str(deptRows[i][0]);
    const name = str(deptRows[i][1]);
    if (code && name) {
      departments.push({ id: code, code, name });
    }
  }
  const defaultDeptId = departments[0]?.id || '901';

  // 2. Terms
  const termRows = getRows('ภาคเรียน');
  const terms = [];
  for (let i = 1; i < termRows.length; i++) {
    const term = str(termRows[i][0]);
    const academicYear = str(termRows[i][1]);
    if (term && academicYear) {
      terms.push({
        id: `${academicYear}-${term}`,
        term,
        academicYear,
        label: `${term}/${academicYear}`,
        isActive: i === termRows.length - 1,
      });
    }
  }
  const activeTermId = terms.find((t) => t.isActive)?.id || terms[0]?.id || '2569-2';

  // 3. Teachers
  const teacherRows = getRows('รายชื่อครู');
  const teachers = [];
  const teacherByName = new Map();
  for (let i = 1; i < teacherRows.length; i++) {
    const code = str(teacherRows[i][0]);
    const fullName = str(teacherRows[i][1]);
    const degree = str(teacherRows[i][2]);
    const position = str(teacherRows[i][3]);
    if (code && fullName) {
      const t = {
        id: code,
        code,
        fullName,
        degree,
        position,
        departmentId: defaultDeptId,
        unavailableSlots: [],
        homeroomPref: { enabled: false, day: 1, period: 1, groupId: '' },
      };
      teachers.push(t);
      teacherByName.set(fullName, t);
    }
  }

  // 4. Student Groups
  const groupRows = getRows('กลุ่มเรียน');
  const studentGroups = [];
  for (let i = 1; i < groupRows.length; i++) {
    const code = str(groupRows[i][0]);
    const name = str(groupRows[i][1]);
    const shortName = str(groupRows[i][2]);
    if (code && name) {
      const level = code.charAt(2) === '3' ? 'ปวส.' : 'ปวช.';
      const yearMatch = shortName.match(/(\d+)\//);
      const yearLevel = yearMatch ? Number(yearMatch[1]) : 1;
      studentGroups.push({
        id: code,
        code,
        name,
        shortName: shortName || name,
        level,
        yearLevel,
        studentCount: 25,
        departmentId: defaultDeptId,
      });
    }
  }

  // 5. Subjects & Assignments from "วิชา+ครูผู้สอน"
  const mainRows = getRows('วิชา+ครูผู้สอน');
  const lookupMap = new Map();
  for (let r = 3; r < mainRows.length; r++) {
    const idx = str(mainRows[r]?.[10]); // Col K
    const name = str(mainRows[r]?.[11]); // Col L
    if (idx && name && /^\d+$/.test(idx)) {
      lookupMap.set(idx, name);
    }
  }

  // Detect missing lookup indices vs teachers
  teachers.forEach((t, idx) => {
    const expectedNum = String(idx + 1);
    if (!lookupMap.has(expectedNum)) {
      warnings.push(`ไม่พบเลขลำดับครูที่ ${expectedNum} (${t.fullName}) ในตาราง K4:L12 ของชีต วิชา+ครูผู้สอน`);
    }
  });

  const subjectsMap = new Map();
  const assignments = [];
  let currentLevel = '';
  let currentMode = 'combined'; // combined | separate
  let currentGroupIds = [];
  let assignIdx = 1;

  const findGroupsForHeader = (levelText, groupText) => {
    const isPvs = levelText.includes('ปวส');
    const level = isPvs ? 'ปวส.' : 'ปวช.';
    const yearMatch = levelText.match(/(\d+)/);
    const yearLevel = yearMatch ? Number(yearMatch[1]) : 1;
    const matches = studentGroups.filter((g) => g.level === level && g.yearLevel === yearLevel);
    // Match 1/1, 1/2 etc. mentioned in header; fallback to first 2 if header says 1/1, 1/2
    if (groupText.includes('/1') && groupText.includes('/2') && !groupText.includes('/3')) {
      return matches.filter((g) => g.shortName.endsWith('/1') || g.shortName.endsWith('/2')).map((g) => g.id);
    }
    return matches.map((g) => g.id);
  };

  for (let r = 2; r < mainRows.length; r++) {
    const row = mainRows[r] || [];
    const colA = str(row[0]);
    const colB = str(row[1]);
    if (!colA || colA === 'รวม') continue;

    if (colA.startsWith('ปวช.') || colA.startsWith('ปวส.')) {
      currentLevel = colA;
      currentMode = colB.includes('แยก') ? 'separate' : 'combined';
      currentGroupIds = findGroupsForHeader(colA, colB);
      continue;
    }

    // Subject row has code like 20001-1004
    if (/^\d{5}-\d{4}$/.test(colA)) {
      const code = colA;
      const name = colB;
      const theoryHours = num(row[2], 0);
      const practiceHours = num(row[3], 0);
      const credits = num(row[4], 0);
      const weeklyHours = num(row[5], theoryHours + practiceHours);
      const totalGroupHours = num(row[6], weeklyHours);
      const teacherNum = str(row[8]);
      const teacherNameFromColH = str(row[7]);
      const resolvedName = lookupMap.get(teacherNum) || teacherNameFromColH;
      const teacher = teacherByName.get(resolvedName);

      const isWorkplace = currentLevel.includes('ปวส. 2');
      const preferredRoomType = isWorkplace
        ? 'workplace'
        : practiceHours > 0
          ? 'lab'
          : 'theory';

      if (!subjectsMap.has(code)) {
        subjectsMap.set(code, {
          id: code,
          code,
          name,
          theoryHours,
          practiceHours,
          credits,
          weeklyHours,
          preferredRoomType,
          splitMode: weeklyHours >= 5 ? 'auto' : 'single',
        });
      }

      if (!teacher) {
        warnings.push(`แถว ${r + 1} (${code} ${name}): ไม่พบครูผู้สอน "${resolvedName}"`);
        continue;
      }

      if (currentMode === 'combined') {
        assignments.push({
          id: `imp-${assignIdx++}`,
          termId: activeTermId,
          subjectId: code,
          teacherId: teacher.id,
          groupIds: currentGroupIds.length ? [...currentGroupIds] : [],
          roomId: preferredRoomType === 'theory' ? 'TH1' : preferredRoomType === 'workplace' ? 'WP1' : 'IT1',
          hoursPerWeek: weeklyHours,
        });
      } else {
        // Separate mode: if totalGroupHours equals weeklyHours, assign to 1st group; else create per group
        const groupsToAssign =
          totalGroupHours <= weeklyHours && currentGroupIds.length > 1
            ? [currentGroupIds[0]]
            : currentGroupIds;
        groupsToAssign.forEach((gid, idx) => {
          assignments.push({
            id: `imp-${assignIdx++}`,
            termId: activeTermId,
            subjectId: code,
            teacherId: teacher.id,
            groupIds: [gid],
            roomId: preferredRoomType === 'workplace' ? 'WP1' : idx % 2 === 0 ? 'IT4' : 'IT5',
            hoursPerWeek: weeklyHours,
          });
        });
      }
    }
  }

  // 6. School name from ตัวอย่างตารางสอน if present
  const sampleRows = getRows('ตัวอย่างตารางสอน');
  const schoolName = str(sampleRows[3]?.[0]) || 'วิทยาลัยเทคนิคระยอง';

  return {
    schoolName,
    departments,
    terms,
    teachers,
    studentGroups,
    subjects: Array.from(subjectsMap.values()),
    assignments,
    warnings,
  };
}
