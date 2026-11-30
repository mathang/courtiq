export const COURSE_CODES = ['SPX101', 'SPX100'] as const;

export type CourseCode = (typeof COURSE_CODES)[number];

export const COURSE_WEEKS = 12;
export const COURSE_INFO = {
  SPX101: { name: 'Introduction to Sport and Exercise Science', court: 'Campus Arena' },
  SPX100: { name: 'Physical Activity and Health', court: 'Alex Headland Blacktop' },
} as const;

export function isCourseCode(value: unknown): value is CourseCode {
  return value === 'SPX101' || value === 'SPX100';
}
