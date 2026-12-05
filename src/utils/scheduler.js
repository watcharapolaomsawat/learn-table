import {
  DAYS,
  PERIODS,
  HARD_CONSTRAINTS,
  isWedActivitySlot,
  slotKey,
} from '../constants/schedule.js';

/**
 * Split a subject assignment's weekly hours into teachable contiguous blocks.
 */
export function buildHourBlocks(hoursPerWeek, subject) {
  const h = Number(hoursPerWeek) || 0;
  if (h <= 0) return [];

  const mode = subject?.splitMode || 'auto';
  const theory = Number(subject?.theoryHours) || 0;
  const practice = Number(subject?.practiceHours) || 0;

  let blocks = [];
  if (mode === 'single') {
    blocks = [h];
  } else if (mode === 'theory_practice' && theory > 0 && practice > 0 && theory + practice === h) {
    blocks = [theory, practice];
  } else if (mode === 'two_parts' && h >= 2) {
    blocks = [Math.ceil(h / 2), Math.floor(h / 2)];
  } else {
    // auto: split >= 5 hours into balanced blocks (max 4 per block)
    if (h <= 4) {
      blocks = [h];
    } else {
      let rem = h;
      while (rem > 0) {
        const take = rem >= 6 ? 3 : rem === 5 ? 3 : rem;
        blocks.push(take);
        rem -= take;
      }
    }
  }

  // Ensure no single block exceeds maximum contiguous window (max 4 morning / 7 afternoon)
  const normalized = [];
  for (const b of blocks) {
    if (b <= 6) {
      normalized.push(b);
    } else {
      let rem = b;
      while (rem > 0) {
        const part = Math.min(4, rem);
        normalized.push(part);
        rem -= part;
      }
    }
  }
  return normalized.filter((x) => x > 0);
}

/**
 * Compute teacher total assigned subject hours for a term.
 */
export function computeTeacherHoursMap(assignments, termId) {
  const map = new Map();
  for (const a of assignments) {
    if (a.termId !== termId) continue;
    const prev = map.get(a.teacherId) || 0;
    map.set(a.teacherId, prev + (Number(a.hoursPerWeek) || 0));
  }
  return map;
}

/**
 * Pre-schedule validation of Hard Constraints before running solver.
 */
export function validatePreSchedule({ termId, teachers, studentGroups, rooms, subjects, assignments }) {
  const termAssignments = assignments.filter((a) => a.termId === termId);
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const groupMap = new Map(studentGroups.map((g) => [g.id, g]));

  const errors = [];
  const warnings = [];

  if (termAssignments.length === 0) {
    errors.push('ยังไม่มีภาระงานสอนในภาคเรียนที่เลือก กรุณากำหนดภาระงานสอนก่อน');
  }

  // Check teacher hours 18-50
  const teacherHours = computeTeacherHoursMap(termAssignments, termId);
  const teacherSummary = teachers.map((t) => {
    const hours = teacherHours.get(t.id) || 0;
    const valid = hours >= HARD_CONSTRAINTS.MIN_TEACHER_HOURS && hours <= HARD_CONSTRAINTS.MAX_TEACHER_HOURS;
    if (!valid) {
      errors.push(
        `ครู "${t.fullName}" มีภาระงาน ${hours} คาบ/สัปดาห์ (เกณฑ์บังคับคือ ${HARD_CONSTRAINTS.MIN_TEACHER_HOURS}–${HARD_CONSTRAINTS.MAX_TEACHER_HOURS} คาบ)`
      );
    }
    return { teacherId: t.id, fullName: t.fullName, hours, valid };
  });

  // Check student group total hours <= 48 (55 total - 5 lunch - 2 Wed activity)
  const groupHours = new Map();
  for (const a of termAssignments) {
    if (!a.groupIds || a.groupIds.length === 0) {
      errors.push(`รายการมอบหมายวิชา ${a.subjectId} ยังไม่ได้ระบุกลุ่มเรียน`);
      continue;
    }
    if (!teacherMap.has(a.teacherId)) {
      errors.push(`รายการมอบหมายวิชา ${a.subjectId} ไม่พบข้อมูลครู (${a.teacherId})`);
    }
    if (!subjectMap.has(a.subjectId)) {
      errors.push(`ไม่พบข้อมูลรายวิชา ${a.subjectId}`);
    }
    if (a.roomId && !roomMap.has(a.roomId)) {
      warnings.push(`รายการมอบหมายวิชา ${a.subjectId} อ้างถึงห้องเรียนที่ไม่พบในระบบ (${a.roomId})`);
    }
    for (const gid of a.groupIds) {
      groupHours.set(gid, (groupHours.get(gid) || 0) + (Number(a.hoursPerWeek) || 0));
    }
  }

  for (const [gid, hours] of groupHours.entries()) {
    if (hours > 48) {
      const gName = groupMap.get(gid)?.shortName || gid;
      errors.push(`กลุ่มเรียน ${gName} มีคาบเรียนรวม ${hours} คาบ เกินจำนวนคาบว่างสูงสุด 48 คาบ/สัปดาห์`);
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    teacherSummary,
    termAssignmentsCount: termAssignments.length,
  };
}

/**
 * Validate any timetable (generated or manually edited) against all Hard & Soft Constraints.
 */
export function validateTimetable(entries, { teachers, studentGroups, rooms, subjects, assignments, termId }) {
  const hardViolations = [];
  const softViolations = [];

  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const groupMap = new Map(studentGroups.map((g) => [g.id, g]));

  const teacherSlotMap = new Map();
  const roomSlotMap = new Map();
  const groupSlotMap = new Map();
  const groupDayOccupied = new Map(); // `${gid}-${day}` -> Set(period)

  for (const e of entries) {
    if (e.type === 'activity') continue;

    // 1. Bounds check
    if (e.day < 1 || e.day > 5 || e.period < 1 || e.period > 11) {
      hardViolations.push(`พบรายการนอกช่วงเวลาที่กำหนด (วัน ${e.day} คาบ ${e.period})`);
    }

    // 2. Wednesday periods 8-9 reserved
    if (isWedActivitySlot(e.day, e.period)) {
      hardViolations.push(`วันพุธ คาบที่ ${e.period} สงวนไว้สำหรับคาบกิจกรรม (พบ ${e.subjectCode || e.type})`);
    }

    // 3. Teacher clash
    if (e.teacherId) {
      const tKey = `${e.teacherId}:${e.day}-${e.period}`;
      if (teacherSlotMap.has(tKey)) {
        const tName = teacherMap.get(e.teacherId)?.fullName || e.teacherId;
        hardViolations.push(`ตารางครูชน: ${tName} วัน${DAYS[e.day - 1]?.name?.replace('วัน', '')} คาบ ${e.period}`);
      } else {
        teacherSlotMap.set(tKey, e);
      }

      // Soft: teacher unavailable slot
      const teacher = teacherMap.get(e.teacherId);
      if (teacher?.unavailableSlots?.includes(slotKey(e.day, e.period))) {
        softViolations.push(
          `ครู ${teacher.fullName} ถูกจัดสอนในเวลาที่ไม่สะดวก (วัน${DAYS[e.day - 1]?.name?.replace('วัน', '')} คาบ ${e.period})`
        );
      }
    }

    // 4. Room clash (workplace rooms allow concurrent external placements)
    if (e.roomId && e.type === 'subject') {
      const room = roomMap.get(e.roomId);
      if (room && room.roomType !== 'workplace') {
        const rKey = `${e.roomId}:${e.day}-${e.period}`;
        if (roomSlotMap.has(rKey)) {
          hardViolations.push(`ห้องเรียนชน: ${room.code} วัน${DAYS[e.day - 1]?.name?.replace('วัน', '')} คาบ ${e.period}`);
        } else {
          roomSlotMap.set(rKey, e);
        }
      }
    }

    // 5. Group clash & track lunch
    for (const gid of e.groupIds || []) {
      const gKey = `${gid}:${e.day}-${e.period}`;
      if (groupSlotMap.has(gKey)) {
        const gName = groupMap.get(gid)?.shortName || gid;
        hardViolations.push(`กลุ่มเรียนชน: ${gName} วัน${DAYS[e.day - 1]?.name?.replace('วัน', '')} คาบ ${e.period}`);
      } else {
        groupSlotMap.set(gKey, e);
      }

      const gdKey = `${gid}:${e.day}`;
      if (!groupDayOccupied.has(gdKey)) groupDayOccupied.set(gdKey, new Set());
      groupDayOccupied.get(gdKey).add(e.period);
    }
  }

  // 6. Lunch break check: every group present on a day must keep Period 4 or 5 free
  for (const g of studentGroups) {
    for (const d of DAYS) {
      const occ = groupDayOccupied.get(`${g.id}:${d.id}`);
      if (occ && occ.has(4) && occ.has(5)) {
        hardViolations.push(`กลุ่ม ${g.shortName} ไม่มีคาบพักกลางวัน (ทั้งคาบ 4 และ 5 ไม่ว่าง) ใน${d.name}`);
      }
    }
  }

  // 7. Teacher weekly hours 18-50
  const termAssignments = assignments.filter((a) => a.termId === termId);
  const teacherSubjectCount = new Map();
  for (const e of entries) {
    if (e.type === 'subject' && e.teacherId) {
      teacherSubjectCount.set(e.teacherId, (teacherSubjectCount.get(e.teacherId) || 0) + 1);
    }
  }
  for (const t of teachers) {
    const count = teacherSubjectCount.get(t.id) || 0;
    if (count < HARD_CONSTRAINTS.MIN_TEACHER_HOURS || count > HARD_CONSTRAINTS.MAX_TEACHER_HOURS) {
      hardViolations.push(
        `ครู ${t.fullName} มีคาบสอน ${count} คาบ/สัปดาห์ (เกณฑ์ ${HARD_CONSTRAINTS.MIN_TEACHER_HOURS}–${HARD_CONSTRAINTS.MAX_TEACHER_HOURS} คาบ)`
      );
    }
  }

  // 8. Check expected vs placed hours per assignment
  const placedByAssign = new Map();
  for (const e of entries) {
    if (e.type === 'subject' && e.assignmentId) {
      placedByAssign.set(e.assignmentId, (placedByAssign.get(e.assignmentId) || 0) + 1);
    }
  }
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  for (const a of termAssignments) {
    const placed = placedByAssign.get(a.id) || 0;
    const expected = Number(a.hoursPerWeek) || 0;
    if (placed !== expected) {
      const subj = subjectMap.get(a.subjectId);
      hardViolations.push(
        `วิชา ${subj?.code || a.subjectId} จัดลงตารางได้ ${placed}/${expected} คาบ`
      );
    }
  }

  // 9. Soft check: Homeroom preference
  for (const t of teachers) {
    if (t.homeroomPref?.enabled && t.homeroomPref.groupId) {
      const hr = entries.find((e) => e.type === 'homeroom' && e.teacherId === t.id);
      if (!hr) {
        softViolations.push(`ไม่สามารถจัดคาบ Home Room ให้ครู ${t.fullName} ได้`);
      } else if (hr.day !== Number(t.homeroomPref.day) || hr.period !== Number(t.homeroomPref.period)) {
        softViolations.push(
          `คาบ Home Room ของครู ${t.fullName} ถูกย้ายจากที่ขอไว้ (จัดไปที่ ${DAYS[hr.day - 1]?.name} คาบ ${hr.period})`
        );
      }
    }
  }

  return {
    hardViolations,
    softViolations,
    hardPassed: hardViolations.length === 0,
    softScore: softViolations.length === 0 ? 100 : Math.max(0, 100 - softViolations.length * 10),
  };
}

/**
 * Main Auto-Scheduler Engine (Constraint Satisfaction + Heuristic Placement + Local Search).
 */
export function generateTimetable({
  termId,
  teachers,
  studentGroups,
  rooms,
  subjects,
  assignments,
  strictTeacherHours = true,
}) {
  const preCheck = validatePreSchedule({
    termId,
    teachers,
    studentGroups,
    rooms,
    subjects,
    assignments,
  });

  if (strictTeacherHours && !preCheck.isValid) {
    return {
      success: false,
      blockedByPreCheck: true,
      preCheck,
      entries: [],
      report: {
        hardViolations: preCheck.errors,
        softViolations: preCheck.warnings,
        hardPassed: false,
        softScore: 0,
      },
    };
  }

  const termAssignments = assignments.filter((a) => a.termId === termId);
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const groupMap = new Map(studentGroups.map((g) => [g.id, g]));

  // State matrices
  const teacherBusy = new Set(); // `${tid}:${day}-${period}`
  const roomBusy = new Set(); // `${rid}:${day}-${period}`
  const groupBusy = new Set(); // `${gid}:${day}-${period}`

  const entries = [];

  // Step 1: Lock Wednesday Periods 8-9 Activity for every active group & teacher
  const allGroupIds = studentGroups.map((g) => g.id);
  for (const p of HARD_CONSTRAINTS.ACTIVITY_PERIODS) {
    entries.push({
      id: `act-wed-${p}`,
      type: 'activity',
      day: HARD_CONSTRAINTS.ACTIVITY_DAY,
      period: p,
      subjectCode: HARD_CONSTRAINTS.ACTIVITY_CODE,
      subjectName: HARD_CONSTRAINTS.ACTIVITY_NAME,
      teacherId: null,
      groupIds: allGroupIds,
      roomId: null,
    });
  }

  const canPlaceSingle = (day, period, teacherId, groupIds, roomId) => {
    if (isWedActivitySlot(day, period)) return false;
    if (teacherId && teacherBusy.has(`${teacherId}:${day}-${period}`)) return false;

    const room = roomId ? roomMap.get(roomId) : null;
    if (room && room.roomType !== 'workplace' && roomBusy.has(`${roomId}:${day}-${period}`)) {
      return false;
    }

    for (const gid of groupIds) {
      if (groupBusy.has(`${gid}:${day}-${period}`)) return false;
      // Check lunch constraint (period 4 or 5 must remain free!)
      if (period === 4 && groupBusy.has(`${gid}:${day}-5`)) return false;
      if (period === 5 && groupBusy.has(`${gid}:${day}-4`)) return false;
    }
    return true;
  };

  const occupySlot = (day, period, teacherId, groupIds, roomId) => {
    if (teacherId) teacherBusy.add(`${teacherId}:${day}-${period}`);
    const room = roomId ? roomMap.get(roomId) : null;
    if (room && room.roomType !== 'workplace') {
      roomBusy.add(`${roomId}:${day}-${period}`);
    }
    for (const gid of groupIds) {
      groupBusy.add(`${gid}:${day}-${period}`);
    }
  };

  const releaseSlot = (day, period, teacherId, groupIds, roomId) => {
    if (teacherId) teacherBusy.delete(`${teacherId}:${day}-${period}`);
    const room = roomId ? roomMap.get(roomId) : null;
    if (room && room.roomType !== 'workplace') {
      roomBusy.delete(`${roomId}:${day}-${period}`);
    }
    for (const gid of groupIds) {
      groupBusy.delete(`${gid}:${day}-${period}`);
    }
  };

  // Build blocks from assignments
  const blocks = [];
  for (const a of termAssignments) {
    const subj = subjectMap.get(a.subjectId);
    const parts = buildHourBlocks(a.hoursPerWeek, subj);
    parts.forEach((len, idx) => {
      blocks.push({
        blockId: `${a.id}__${idx}`,
        assignmentId: a.id,
        subjectId: a.subjectId,
        subjectCode: subj?.code || a.subjectId,
        subjectName: subj?.name || '',
        teacherId: a.teacherId,
        groupIds: a.groupIds || [],
        roomId: a.roomId || '',
        preferredRoomType: subj?.preferredRoomType || 'theory',
        length: len,
        // Sort difficulty heuristic: combined groups & larger blocks & fewer rooms first
        difficulty: (a.groupIds?.length || 1) * 20 + len * 10 + (a.roomId ? 5 : 0),
      });
    });
  }

  blocks.sort((a, b) => b.difficulty - a.difficulty);

  // Pick candidate rooms in order of suitability
  const getCandidateRooms = (block) => {
    const preferred = block.roomId ? [block.roomId] : [];
    const totalStudents = block.groupIds.reduce(
      (sum, gid) => sum + (Number(groupMap.get(gid)?.studentCount) || 25),
      0
    );
    const others = rooms
      .filter((r) => r.id !== block.roomId)
      .sort((a, b) => {
        const aTypeMatch = a.roomType === block.preferredRoomType ? 0 : 1;
        const bTypeMatch = b.roomType === block.preferredRoomType ? 0 : 1;
        if (aTypeMatch !== bTypeMatch) return aTypeMatch - bTypeMatch;
        const aCapOk = (a.capacity || 40) >= totalStudents ? 0 : 1;
        const bCapOk = (b.capacity || 40) >= totalStudents ? 0 : 1;
        return aCapOk - bCapOk;
      })
      .map((r) => r.id);
    return [...preferred, ...others];
  };

  const assignmentUsedDays = new Map(); // assignmentId -> Set(day)
  const unplacedBlocks = [];

  // Precompute preferred Homeroom slots so subjects softly avoid them
  const homeroomTeacherSlots = new Set();
  const homeroomGroupSlots = new Set();
  for (const t of teachers) {
    if (t.homeroomPref?.enabled && t.homeroomPref.groupId) {
      const d = Number(t.homeroomPref.day) || 1;
      const p = Number(t.homeroomPref.period) || 1;
      homeroomTeacherSlots.add(`${t.id}:${d}-${p}`);
      homeroomGroupSlots.add(`${t.homeroomPref.groupId}:${d}-${p}`);
    }
  }

  // Score a candidate (day, startPeriod, roomId) - lower is better
  const scorePlacement = (block, day, startPeriod, roomId) => {
    let score = 0;
    const teacher = teacherMap.get(block.teacherId);

    // Heavy penalty for teacher unavailable slots and preferred homeroom slots (Soft Constraints)
    for (let offset = 0; offset < block.length; offset++) {
      const p = startPeriod + offset;
      if (teacher?.unavailableSlots?.includes(slotKey(day, p))) {
        score += 1000;
      }
      if (homeroomTeacherSlots.has(`${block.teacherId}:${day}-${p}`)) {
        score += 500;
      }
      for (const gid of block.groupIds) {
        if (homeroomGroupSlots.has(`${gid}:${day}-${p}`)) {
          score += 500;
        }
      }
      // Slight preference for periods 1-7 over late evening 10-11
      if (p >= 10) score += 15;
      else if (p >= 8) score += 3;
    }

    // Prefer spreading different blocks of same assignment across different days
    const usedDays = assignmentUsedDays.get(block.assignmentId);
    if (usedDays && usedDays.has(day)) {
      score += 40;
    }

    // Slight bonus for using assigned room
    if (block.roomId && roomId !== block.roomId) {
      score += 20;
    }

    // Prefer filling morning/mid-day evenly
    score += startPeriod * 0.5 + (day % 2) * 0.2;
    return score;
  };

  const findBestPlacement = (block) => {
    const candidateRooms = getCandidateRooms(block);
    let best = null;

    for (let day = 1; day <= 5; day++) {
      for (let startP = 1; startP <= 11 - block.length + 1; startP++) {
        // Test assigned room first, fallback to alternative compatible room if needed
        for (let rIdx = 0; rIdx < candidateRooms.length; rIdx++) {
          const roomId = candidateRooms[rIdx];
          let fits = true;

          // Tentatively occupy slot by slot within block so lunch check works across consecutive 4 & 5!
          const placedTemp = [];
          for (let offset = 0; offset < block.length; offset++) {
            const p = startP + offset;
            if (!canPlaceSingle(day, p, block.teacherId, block.groupIds, roomId)) {
              fits = false;
              break;
            }
            occupySlot(day, p, block.teacherId, block.groupIds, roomId);
            placedTemp.push(p);
          }
          for (const p of placedTemp) {
            releaseSlot(day, p, block.teacherId, block.groupIds, roomId);
          }

          if (fits) {
            const sc = scorePlacement(block, day, startP, roomId);
            if (!best || sc < best.score) {
              best = { day, startPeriod: startP, roomId, score: sc };
            }
            // If primary room fits with 0 soft penalty, no need to test worse rooms at same slot
            if (rIdx === 0 && sc < 1000) break;
          }
        }
      }
    }
    return best;
  };

  const commitBlock = (block, day, startPeriod, roomId) => {
    for (let offset = 0; offset < block.length; offset++) {
      const p = startPeriod + offset;
      occupySlot(day, p, block.teacherId, block.groupIds, roomId);
      entries.push({
        id: `${block.blockId}-p${p}`,
        type: 'subject',
        assignmentId: block.assignmentId,
        blockId: block.blockId,
        day,
        period: p,
        subjectId: block.subjectId,
        subjectCode: block.subjectCode,
        subjectName: block.subjectName,
        teacherId: block.teacherId,
        groupIds: block.groupIds,
        roomId,
      });
    }
    if (!assignmentUsedDays.has(block.assignmentId)) {
      assignmentUsedDays.set(block.assignmentId, new Set());
    }
    assignmentUsedDays.get(block.assignmentId).add(day);
  };

  // Step 2: Place all subject blocks; if a long block fails, split it into smaller 1-hour / 2-hour pieces and retry!
  for (const block of blocks) {
    const best = findBestPlacement(block);
    if (best) {
      commitBlock(block, best.day, best.startPeriod, best.roomId);
    } else if (block.length > 1) {
      // Fallback: split block into 1-hour pieces so we never leave hours unscheduled if fragmented slots exist
      let splitFailed = false;
      for (let i = 0; i < block.length; i++) {
        const unitBlock = { ...block, blockId: `${block.blockId}_u${i}`, length: 1 };
        const unitBest = findBestPlacement(unitBlock);
        if (unitBest) {
          commitBlock(unitBlock, unitBest.day, unitBest.startPeriod, unitBest.roomId);
        } else {
          splitFailed = true;
          unplacedBlocks.push(unitBlock);
        }
      }
      if (!splitFailed) {
        // placed cleanly via split
      }
    } else {
      unplacedBlocks.push(block);
    }
  }

  // Step 3: Place Soft Constraint Homeroom (1 period per enabled teacher)
  for (const t of teachers) {
    if (!t.homeroomPref?.enabled || !t.homeroomPref.groupId) continue;
    const targetGroupId = t.homeroomPref.groupId;
    const prefDay = Number(t.homeroomPref.day) || 1;
    const prefPeriod = Number(t.homeroomPref.period) || 1;

    // Try preferred slot first
    if (canPlaceSingle(prefDay, prefPeriod, t.id, [targetGroupId], null)) {
      occupySlot(prefDay, prefPeriod, t.id, [targetGroupId], null);
      entries.push({
        id: `hr-${t.id}`,
        type: 'homeroom',
        day: prefDay,
        period: prefPeriod,
        subjectCode: 'HOMEROOM',
        subjectName: 'กิจกรรมโฮมรูม (Home Room)',
        teacherId: t.id,
        groupIds: [targetGroupId],
        roomId: null,
      });
    } else {
      // Try any other valid slot for teacher + group
      let placed = false;
      for (let d = 1; d <= 5 && !placed; d++) {
        for (let p = 1; p <= 11 && !placed; p++) {
          if (t.unavailableSlots?.includes(slotKey(d, p))) continue;
          if (canPlaceSingle(d, p, t.id, [targetGroupId], null)) {
            occupySlot(d, p, t.id, [targetGroupId], null);
            entries.push({
              id: `hr-${t.id}`,
              type: 'homeroom',
              day: d,
              period: p,
              subjectCode: 'HOMEROOM',
              subjectName: 'กิจกรรมโฮมรูม (Home Room)',
              teacherId: t.id,
              groupIds: [targetGroupId],
              roomId: null,
            });
            placed = true;
          }
        }
      }
    }
  }

  const report = validateTimetable(entries, {
    teachers,
    studentGroups,
    rooms,
    subjects,
    assignments,
    termId,
  });

  if (unplacedBlocks.length > 0) {
    report.hardViolations.push(
      `มี ${unplacedBlocks.length} คาบที่ไม่สามารถหาช่องว่างลงตารางได้โดยไม่ชนเงื่อนไขบังคับ`
    );
    report.hardPassed = false;
  }

  return {
    success: report.hardPassed,
    blockedByPreCheck: false,
    preCheck,
    entries,
    report,
    generatedAt: new Date().toISOString(),
  };
}
