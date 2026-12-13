import { AuditLogRow } from '../../core/models/exceptions';

/**
 * أسماء حقول سجل التعديلات كما تظهر في شاشات التعديلات الاستثنائية بالحرف.
 * بنود الدرجة تُحل من `fieldLabel` القادم من الباك (نفس أسماء المودال)،
 * وهذه الخريطة احتياطي للحقول المعروفة وبنود الدرجة الأكثر شيوعًا.
 */
export const AUDIT_FIELD_LABELS: Record<string, string> = {
  created: 'إنشاء المستند',
  status: 'الحالة',
  applicant: 'المتقدم',
  prize: 'الجائزة',
  prizeId: 'الجائزة',
  sector: 'القطاع',
  sectorId: 'القطاع',
  nextEligibleYear: 'سنة الإفراج',
  lastParticipationYear: 'سنة آخر مشاركة',
  reason: 'السبب',
  active: 'الحالة',
  judgingStatus: 'حالة التحكيم',
  lockedByJudgeAt: 'تاريخ إغلاق التحكيم',
  statusOfJudgment: 'حكم التحكيم',
  verdict: 'حكم التحكيم',
  body: 'نص الملاحظة',
  note: 'نص الملاحظة',
  visibility: 'مَن يراها',
  visibleToApplicant: 'مَن يراها',
  notifyApplicant: 'إشعار المتقدم',
  notifyJudge: 'إشعار المحكم',
  referenceCode: 'كود الطلب',
  finalAvgScore: 'المتوسط النهائي',
};

/** بنود الدرجة بحسب اسم الحقل الأخير — احتياطي؛ الأساسي `fieldLabel` من الباك. */
export const SCORE_LEAF_LABELS: Record<string, string> = {
  total: 'الإجمالي',
  finalScore: 'الدرجة النهائية',
  hindexScore: 'عدد H-index',
  citationsScore: 'معدل عدد الاستشهادات Citations',
  researchScore: 'درجة البحث',
  researcherRoleScore: 'درجة دور الباحث',
  awardsGrantsPatents: 'الجوائز والمنح وبراءات الاختراع',
  thesisSupervision: 'الإشراف على الرسائل العلمية',
  administrativePositions: 'المناصب الإدارية',
  communityActivities: 'الأنشطة المجتمعية',
};

export function auditFieldLabel(row: AuditLogRow): string {
  if (row.fieldLabel) return row.fieldLabel;
  const known = AUDIT_FIELD_LABELS[row.field];
  if (known) return known;
  if (row.field.startsWith('evaluation.')) {
    const relative = row.field.slice('evaluation.'.length);
    const parts = relative.split('.');
    const leaf = parts[parts.length - 1];
    if (leaf === 'note') return 'ملاحظة صف البحث';
    return SCORE_LEAF_LABELS[leaf] || SCORE_LEAF_LABELS[parts[0]] || leaf;
  }
  return row.field;
}

export const JUDGING_STATUS_LABELS: Record<string, string> = {
  not_started: 'لم يبدأ التحكيم',
  started: 'بدأ التحكيم',
  finished: 'أنهى التحكيم',
};

export const ROLE_LABELS: Record<string, string> = {
  admin: 'مدير نظام',
  supervisor: 'رئيس لجنة',
  judge: 'محكّم',
  applicant: 'متقدم',
};

export function auditRoleLabel(role?: string | null): string {
  if (!role) return '—';
  return ROLE_LABELS[role] || role;
}

export function formatAuditValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (field === 'judgingStatus' && typeof value === 'string') {
    return JUDGING_STATUS_LABELS[value] || value;
  }
  if (field === 'visibility' && typeof value === 'string') {
    const labels: Record<string, string> = {
      applicant: 'المتقدم والإدارة',
      applicant_and_admin: 'المتقدم والإدارة',
      judge: 'المحكم',
      internal: 'الإدارة فقط',
      admin_only: 'الإدارة فقط',
    };
    return labels[value] || value;
  }
  if (field === 'status' && typeof value === 'string') {
    const labels: Record<string, string> = { active: 'نشطة', archived: 'مؤرشفة' };
    return labels[value] || value;
  }
  if (typeof value === 'boolean') {
    if (field === 'visibleToApplicant') return value ? 'المتقدم والإدارة' : 'الإدارة فقط';
    if (field === 'notifyApplicant') return value ? 'يُشعَر' : 'بدون إشعار';
    if (field === 'notifyJudge') return value ? 'يُشعَر' : 'بدون إشعار';
    return value ? 'نشط' : 'غير نشط';
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit' });
    }
  }
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return '—';
    }
  }
  return String(value);
}

export interface AuditMovementChange {
  _id?: string;
  field: string;
  fieldLabel?: string | null;
  from: unknown;
  to: unknown;
  before?: unknown;
  after?: unknown;
  row?: AuditLogRow;
}

export interface AuditMovement {
  actor: AuditLogRow['actor'];
  actorRole?: string | null;
  createdAt?: string | null;
  at?: string | null;
  reason?: string | null;
  changes: AuditMovementChange[];
}

/** تجميع صفوف السجل بالحركة (فاعل + دور + وقت + سبب) — احتياطي لعميل لا يرجع `movements`. */
export function groupAuditRows(rows: AuditLogRow[]): AuditMovement[] {
  const movements: AuditMovement[] = [];
  const byKey = new Map<string, AuditMovement>();
  for (const row of rows || []) {
    const actorId = row.actor?._id || '';
    const at = row.at || row.createdAt || null;
    const key = [actorId, row.actorRole || '', at || '', row.reason || ''].join('|');
    let movement = byKey.get(key);
    if (!movement) {
      movement = {
        actor: row.actor || null,
        actorRole: row.actorRole || null,
        createdAt: at,
        at,
        reason: row.reason || null,
        changes: [],
      };
      byKey.set(key, movement);
      movements.push(movement);
    }
    movement.changes.push({
      _id: row._id,
      field: row.field,
      fieldLabel: row.fieldLabel || null,
      from: row.from ?? row.before ?? null,
      to: row.to ?? row.after ?? null,
      before: row.before ?? null,
      after: row.after ?? null,
      row,
    });
  }
  return movements;
}

/** هل يمكن استرجاع هذا الصف عبر restoreHistory؟ */
export function canRestoreAuditRow(row: AuditLogRow): boolean {
  if (row.field === 'created' || row.field === 'note') return false;
  return row.entityType === 'eligibility' || row.entityType === 'evaluation' || row.entityType === 'note';
}
