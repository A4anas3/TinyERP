import { describe, expect, it } from 'vitest';
import {
  canPerformAction,
  getMenuForRole,
  getMobileNavForRole,
  getLoginDestination,
  getRoleHomePath,
  resolvePrimaryRole,
} from '@/permissions/permissions';

function userWithRole(role) {
  return { authUserId: 'u1', email: `${role.toLowerCase()}@test.local`, role, roles: [role] };
}

describe('permissions & role matrix', () => {
  it('restores only a destination suitable for the signed-in role', () => {
    expect(getLoginDestination('LEARNER', '/staff/today')).toBe('/learner');
    expect(getLoginDestination('STAFF', '/owner/dashboard')).toBe('/staff/today');
    expect(getLoginDestination('INSTRUCTOR', '/no-access')).toBe('/instructor/timetable');
    expect(getLoginDestination('STAFF', '/staff/scheduling')).toBe('/staff/scheduling');
    expect(getLoginDestination('OWNER', '//external.example')).toBe('/owner/dashboard');
  });

  it('resolves primary role strictly by priority and never translates ADMIN or USER', () => {
    expect(resolvePrimaryRole(['PARENT', 'STAFF'])).toBe('STAFF');
    expect(resolvePrimaryRole(['STAFF', 'OWNER'])).toBe('OWNER');
    expect(resolvePrimaryRole(['ADMIN'])).toBeNull();
    expect(resolvePrimaryRole(['USER'])).toBeNull();
    expect(resolvePrimaryRole(['ADMIN', 'USER'])).toBeNull();
  });

  it('maps each role to its distinct workspace home', () => {
    expect(getRoleHomePath('OWNER')).toBe('/owner/dashboard');
    expect(getRoleHomePath('STAFF')).toBe('/staff/today');
    expect(getRoleHomePath('INSTRUCTOR')).toBe('/instructor/timetable');
    expect(getRoleHomePath('LEARNER')).toBe('/learner');
    expect(getRoleHomePath('PARENT')).toBe('/parent');
  });

  it('enforces menu hiding across all five roles', () => {
    const ownerMenus = getMenuForRole('OWNER').map((m) => m.menuKey);
    const staffMenus = getMenuForRole('STAFF').map((m) => m.menuKey);
    const instructorMenus = getMenuForRole('INSTRUCTOR').map((m) => m.menuKey);
    const learnerMenus = getMenuForRole('LEARNER').map((m) => m.menuKey);
    const parentMenus = getMenuForRole('PARENT').map((m) => m.menuKey);

    expect(ownerMenus).toContain('reports');
    expect(ownerMenus).toContain('settings');
    expect(ownerMenus).toContain('tinyai');

    expect(staffMenus).not.toContain('reports');
    expect(staffMenus).not.toContain('settings');
    expect(staffMenus).toContain('enquiries');
    expect(staffMenus).toContain('tinyai');
    expect(staffMenus).toContain('users');

    expect(instructorMenus).not.toContain('enquiries');
    expect(instructorMenus).not.toContain('learners');
    expect(instructorMenus).not.toContain('licence');
    expect(instructorMenus).not.toContain('users');
    expect(instructorMenus).toContain('vehicles');

    expect(learnerMenus).not.toContain('enquiries');
    expect(learnerMenus).not.toContain('instructors');
    expect(learnerMenus).not.toContain('vehicles');
    expect(learnerMenus).not.toContain('users');

    expect(parentMenus).not.toContain('enquiries');
    expect(parentMenus).not.toContain('vehicles');
    expect(parentMenus).not.toContain('instructors');
    expect(parentMenus).not.toContain('users');
  });

  it.each([
    ['OWNER', '/staff/tinyai'],
    ['STAFF', '/staff/tinyai'],
    ['INSTRUCTOR', '/instructor/tinyai'],
    ['LEARNER', '/learner/tinyai'],
    ['PARENT', '/parent/tinyai'],
  ])('gives %s one TinyAI tab inside their own workspace', (role, path) => {
    expect(getMenuForRole(role).filter((item) => item.menuKey === 'tinyai').map((item) => item.path)).toEqual([path]);
  });

  it.each(['OWNER', 'STAFF'])('puts user management last for %s on desktop and mobile', (role) => {
    const path = '/' + role.toLowerCase() + '/users';
    expect(getMenuForRole(role).at(-1)).toMatchObject({ label: 'User Management', path });
    expect(getMobileNavForRole(role).at(-1)).toMatchObject({ mobileLabel: 'Users', path });
  });

  it('enforces sensitive action guards', () => {
    expect(canPerformAction(userWithRole('OWNER'), 'viewInstructorRates')).toBe(true);
    expect(canPerformAction(userWithRole('STAFF'), 'viewInstructorRates')).toBe(false);
    expect(canPerformAction(userWithRole('STAFF'), 'managePayroll')).toBe(false);
    expect(canPerformAction(userWithRole('STAFF'), 'viewSalaryExpenses')).toBe(false);
    expect(canPerformAction(userWithRole('STAFF'), 'schoolWideSearch')).toBe(true);
    expect(canPerformAction(userWithRole('INSTRUCTOR'), 'schoolWideSearch')).toBe(false);
    expect(canPerformAction(userWithRole('LEARNER'), 'schoolWideSearch')).toBe(false);
    expect(canPerformAction(userWithRole('PARENT'), 'viewStaffNotes')).toBe(false);
  });
});
