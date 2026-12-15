import { describe, expect, it } from 'vitest';
import {
  buildInspectionStamp,
  canDeleteHandoverMessage,
  getRolePermissions,
  resolveRoleFromAuthUser,
} from '../utils/permissions';

describe('permissions', () => {
  it('grants full permissions to admin', () => {
    expect(getRolePermissions('admin')).toEqual({
      canInspect: true,
      canManageData: true,
      canManageInspectors: true,
      canViewInspectorName: true,
      canViewChangeLogs: true,
      canExportCsv: true,
      canUseHandoverBoard: true,
      canViewRoster: true,
      canManageRoster: true,
      allowedTabs: [
        'dashboard',
        'table',
        'report',
        'roster',
        'upload',
        'qc_stats',
        'logs',
        'settings',
      ],
    });
  });

  it('restricts qc to inspection, analytics, and export without settings or change logs', () => {
    expect(getRolePermissions('qc')).toEqual({
      canInspect: true,
      canManageData: false,
      canManageInspectors: false,
      canViewInspectorName: true,
      canViewChangeLogs: false,
      canExportCsv: true,
      canUseHandoverBoard: true,
      canViewRoster: true,
      canManageRoster: false,
      allowedTabs: ['dashboard', 'table', 'report', 'roster'],
    });
  });

  it('restricts guest to strictly read-only views without inspector names, settings, or CSV export', () => {
    expect(getRolePermissions('guest')).toEqual({
      canInspect: false,
      canManageData: false,
      canManageInspectors: false,
      canViewInspectorName: false,
      canViewChangeLogs: false,
      canExportCsv: false,
      canUseHandoverBoard: false,
      canViewRoster: false,
      canManageRoster: false,
      allowedTabs: ['dashboard', 'table'],
    });
  });

  it('resolves role from Firebase auth user accurately', () => {
    expect(resolveRoleFromAuthUser(null, 'admin@mgps.local', 'qc@mgps.local')).toBeNull();
    expect(
      resolveRoleFromAuthUser({ isAnonymous: true }, 'admin@mgps.local', 'qc@mgps.local'),
    ).toBe('guest');
    expect(
      resolveRoleFromAuthUser(
        { isAnonymous: false, email: 'ADMIN@MGPS.LOCAL' },
        'admin@mgps.local',
        'qc@mgps.local',
      ),
    ).toBe('admin');
    expect(
      resolveRoleFromAuthUser(
        { isAnonymous: false, email: 'qc@mgps.local' },
        'admin@mgps.local',
        'qc@mgps.local',
      ),
    ).toBe('qc');
    expect(
      resolveRoleFromAuthUser(
        { isAnonymous: false, email: 'stranger@example.com' },
        'admin@mgps.local',
        'qc@mgps.local',
      ),
    ).toBeNull();
  });

  it('stamps actor name and ISO timestamp for inspection audit trail', () => {
    const fixedIso = '2026-12-10T14:30:00.000Z';
    expect(buildInspectionStamp('  陳大文 ', fixedIso)).toEqual({
      inspectedBy: '陳大文',
      inspectedAt: fixedIso,
    });
  });

  it('allows admin to delete any handover message and qc to delete only own messages', () => {
    const qcMsg = { author: '小明', authorRole: 'qc' as const };
    const otherQcMsg = { author: '小華', authorRole: 'qc' as const };
    const adminMsg = { author: 'Admin', authorRole: 'admin' as const };

    expect(canDeleteHandoverMessage('admin', 'Admin', qcMsg)).toBe(true);
    expect(canDeleteHandoverMessage('admin', 'Admin', adminMsg)).toBe(true);
    expect(canDeleteHandoverMessage('qc', '小明', qcMsg)).toBe(true);
    expect(canDeleteHandoverMessage('qc', '小明', otherQcMsg)).toBe(false);
    expect(canDeleteHandoverMessage('qc', '小明', adminMsg)).toBe(false);
    expect(canDeleteHandoverMessage('qc', '', qcMsg)).toBe(false);
    expect(canDeleteHandoverMessage('guest', '', qcMsg)).toBe(false);
  });
});
