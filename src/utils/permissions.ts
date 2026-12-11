import type { RolePermissions, UserRole } from '../types/qc';

export const getRolePermissions = (role: UserRole): RolePermissions => ({
  canInspect: role === 'admin' || role === 'qc',
  canManageData: role === 'admin',
  canManageInspectors: role === 'admin',
  canViewInspectorName: role === 'admin' || role === 'qc',
  canViewChangeLogs: role === 'admin',
  canExportCsv: role === 'admin' || role === 'qc',
  allowedTabs:
    role === 'admin'
      ? ['dashboard', 'table', 'upload', 'qc_stats', 'logs', 'settings']
      : ['dashboard', 'table'],
});

export interface AuthUserLike {
  isAnonymous?: boolean;
  email?: string | null;
}

export const resolveRoleFromAuthUser = (
  user: AuthUserLike | null | undefined,
  adminEmail: string,
  qcEmail: string,
): UserRole | null => {
  if (!user) return null;
  if (user.isAnonymous) return 'guest';

  const normalizedEmail = String(user.email || '').trim().toLowerCase();
  if (!normalizedEmail) return null;

  if (adminEmail && normalizedEmail === adminEmail.trim().toLowerCase()) return 'admin';
  if (qcEmail && normalizedEmail === qcEmail.trim().toLowerCase()) return 'qc';
  return null;
};

export const buildInspectionStamp = (
  actorName: string,
  nowIso: string = new Date().toISOString(),
): { inspectedBy: string; inspectedAt: string } => ({
  inspectedBy: String(actorName || '').trim(),
  inspectedAt: nowIso,
});
