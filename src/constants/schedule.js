export const DAYS = [
  { id: 1, name: 'วันจันทร์', shortName: 'จ.' },
  { id: 2, name: 'วันอังคาร', shortName: 'อ.' },
  { id: 3, name: 'วันพุธ', shortName: 'พ.' },
  { id: 4, name: 'วันพฤหัสบดี', shortName: 'พฤ.' },
  { id: 5, name: 'วันศุกร์', shortName: 'ศ.' },
];

export const PERIODS = [
  { id: 1, label: '1', time: '08:30-09:30' },
  { id: 2, label: '2', time: '09:30-10:30' },
  { id: 3, label: '3', time: '10:30-11:30' },
  { id: 4, label: '4', time: '11:30-12:30', isLunchOption: true },
  { id: 5, label: '5', time: '12:30-13:30', isLunchOption: true },
  { id: 6, label: '6', time: '13:30-14:30' },
  { id: 7, label: '7', time: '14:30-15:30' },
  { id: 8, label: '8', time: '15:30-16:30', isWedActivity: true },
  { id: 9, label: '9', time: '16:30-17:30', isWedActivity: true },
  { id: 10, label: '10', time: '17:30-18:30' },
  { id: 11, label: '11', time: '18:30-19:30' },
];

export const FLAG_CEREMONY = {
  label: 'กิจกรรมหน้าเสาธง',
  time: '08:00-08:30',
};

export const HARD_CONSTRAINTS = {
  MIN_TEACHER_HOURS: 18,
  MAX_TEACHER_HOURS: 50,
  LUNCH_PERIODS: [4, 5],
  ACTIVITY_DAY: 3, // วันพุธ
  ACTIVITY_PERIODS: [8, 9], // คาบ 8-9 (15:30-17:30)
  ACTIVITY_CODE: '30000-2002',
  ACTIVITY_NAME: 'กิจกรรมองค์การวิชาชีพ 1',
};

export const ROOM_TYPES = [
  { id: 'theory', label: 'ห้องทฤษฎี' },
  { id: 'lab', label: 'ห้องปฏิบัติการคอมพิวเตอร์' },
  { id: 'workplace', label: 'สถานประกอบการ' },
];

export const SPLIT_MODES = [
  { id: 'auto', label: 'แบ่งช่วงอัตโนมัติ (แนะนำไม่เกิน 3-4 คาบ/ช่วง)' },
  { id: 'single', label: 'จัดต่อเนื่องรวดเดียวในวันเดียว' },
  { id: 'theory_practice', label: 'แยกคาบทฤษฎี (ท.) และปฏิบัติ (ป.)' },
  { id: 'two_parts', label: 'แบ่งเป็น 2 ช่วงเท่าๆ กัน' },
];

export function slotKey(day, period) {
  return `${day}-${period}`;
}

export function isWedActivitySlot(day, period) {
  return day === HARD_CONSTRAINTS.ACTIVITY_DAY && HARD_CONSTRAINTS.ACTIVITY_PERIODS.includes(period);
}
