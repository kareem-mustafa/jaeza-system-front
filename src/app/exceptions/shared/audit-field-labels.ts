import { AuditLogRow } from '../../core/models/exceptions';
import { formatDdMmYyyyTime } from '../../core/utils/date-input';
import { APPLICATION_STATUS_LABELS, ApplicationStatus } from '../../core/models/scientificPublishingFiles';

/**
 * أسماء حقول سجل التعديلات كما تظهر في شاشات التعديلات الاستثنائية بالحرف.
 * بنود الدرجة تُحل من `fieldLabel` القادم من الباك (نفس أسماء المودال)،
 * وهذه الخريطة احتياطي للحقول المعروفة وبنود الدرجة الأكثر شيوعًا.
 */
export const AUDIT_FIELD_LABELS: Record<string, string> = {
  created: 'إنشاء المستند',
  status: 'الحالة',
  applicant: 'المتقدم',
  userId: 'المتقدم',
  prize: 'الجائزة',
  prizeId: 'الجائزة',
  sector: 'القطاع',
  sectorId: 'القطاع',
  nextEligibleYear: 'سنة الإفراج',
  lastParticipationYear: 'سنة آخر مشاركة',
  reason: 'السبب',
  active: 'الحالة',
  judgingStatus: 'حالة التحكيم',
  lockedByJudgeAt: 'تاريخ إنهاء التحكيم',
  statusOfJudgment: 'حكم التحكيم',
  verdict: 'حكم التحكيم',
  body: 'نص الملاحظة',
  note: 'نص الملاحظة',
  visibility: 'مَن يراها',
  visibleToApplicant: 'مَن يراها',
  notifyApplicant: 'إشعار صاحب الطلب',
  notifyJudge: 'إشعار المحكم',
  referenceCode: 'كود الطلب',
  finalAvgScore: 'المتوسط النهائي',
};

/** بنود الدرجة بحسب اسم الحقل الأخير — احتياطي؛ الأساسي `fieldLabel` من الباك. */
export const SCORE_LEAF_LABELS: Record<string, string> = {
  total: 'الإجمالي',
  finalScore: 'الدرجة النهائية',
  hindexScore: 'مؤشر هيرش (H-index)',
  citationsScore: 'متوسط عدد الاستشهادات',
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
    if (row.field.startsWith('participation.')) {
    const parts = row.field.split('.');
    const leaf = parts[parts.length - 1] || row.field;
    const labels: Record<string, string> = {
      applicationId: 'الطلب المرتبط بالمشاركة',
      userId: 'متقدم المشاركة',
      awardId: 'الجائزة الفرعية للمشاركة',
      prizeId: 'جائزة المشاركة',
      sectorId: 'قطاع المشاركة',
      submissionYear: 'سنة تقديم المشاركة',
      submittedAt: 'تاريخ تقديم المشاركة',
      applicationStatus: 'حالة المشاركة',
      source: 'مصدر المشاركة',
      note: 'ملاحظة المشاركة',
      createdAt: 'تاريخ تسجيل المشاركة',
    };
    return labels[leaf] || ('مشاركة: ' + leaf);
  }
  if (row.field.startsWith('evaluation.')) {
    let relative = row.field.slice('evaluation.'.length);
    // ملاحظة معيار/قسم: نترجم آخر جزء من المسار كما في بنود الدرجة.
    if (relative.startsWith('notes.')) relative = relative.slice('notes.'.length);
    const parts = relative.split('.');
    const leaf = parts[parts.length - 1];
    if (leaf === 'note') return 'ملاحظة صف البحث';
    return SCORE_LEAF_LABELS[leaf] || SCORE_LEAF_LABELS[parts[0]] || leaf || row.field;
  }
  // آخر حلّ: اسم الحقل نفسه محفوظ في السجل — ما نعرضش «حقل غير معروف».
  return row.field;
}

export const JUDGING_STATUS_LABELS: Record<string, string> = {
  not_started: 'لم يبدأ التحكيم',
  started: 'بدأ التحكيم',
  finished: 'أنهى التحكيم',
};

export const ROLE_LABELS: Record<string, string> = {
  admin: 'مدير نظام',
  supervisor: 'مشرف',
  judge: 'محكّم',
  applicant: 'متقدم',
};

export function auditRoleLabel(role?: string | null): string {
  if (!role) return '—';
  return ROLE_LABELS[role] || 'دور غير معروف';
}

function formatObjectValue(value: unknown): string {
  if (Array.isArray(value)) {
    if (value.length === 0) return '—';
    const parts = value
      .map((item) => {
        if (item === null || item === undefined) return '';
        if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') return String(item);
        if (typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          const label =
            obj['title'] ?? obj['name'] ?? obj['label'] ?? obj['fullName'] ??
            obj['referenceCode'] ?? obj['journalTitle'] ?? obj['researchTitle'] ?? obj['_id'] ?? obj['id'];
          if (label !== undefined && label !== null && String(label).trim() !== '') return String(label);
          try { return JSON.stringify(item); } catch { return ''; }
        }
        return String(item);
      })
      .filter((x) => x && String(x).trim());
    const joined = parts.join('، ');
    return joined.length > 140 ? joined.slice(0, 137) + '...' : joined;
  }
  const obj = value as Record<string, unknown>;
  const entries = Object.entries(obj).filter(([k, v]) => v !== null && v !== undefined && v !== '' && k !== '__v' && k !== '_id');
  if (entries.length === 0) {
    const id = obj['_id'] ?? obj['id'];
    return id ? String(id) : '';
  }
  const preferred = obj['title'] ?? obj['name'] ?? obj['label'] ?? obj['fullName'] ?? obj['referenceCode'] ?? obj['journalTitle'] ?? obj['researchTitle'];
  if (preferred !== undefined && preferred !== null && String(preferred).trim() !== '' && entries.length <= 2) {
    return String(preferred);
  }
  const parts = entries.slice(0, 4).map(([k, v]) => {
    const val = typeof v === 'object' ? (Array.isArray(v) ? `[${(v as unknown[]).length}]` : '…') : String(v);
    const keyLabel = AUDIT_FIELD_LABELS[k] || k;
    return `${keyLabel}: ${val}`;
  });
  const suffix = entries.length > 4 ? ` (+${entries.length - 4})` : '';
  const joined = parts.join(' | ') + suffix;
  return joined.length > 180 ? joined.slice(0, 177) + '...' : joined;
}

export function formatAuditValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (field === 'judgingStatus' && typeof value === 'string') {
    return JUDGING_STATUS_LABELS[value] || 'حالة تحكيم غير معروفة';
  }
  if (field === 'visibility' && typeof value === 'string') {
    const labels: Record<string, string> = {
      applicant: 'صاحب الطلب والإدارة',
      applicant_and_admin: 'صاحب الطلب والإدارة',
      judge: 'المحكم',
      internal: 'الإدارة فقط',
      admin_only: 'الإدارة فقط',
    };
    return labels[value] || 'قيمة غير معروفة';
  }
  if (field === 'status' && typeof value === 'string') {
    const labels: Record<string, string> = { active: 'نشطة', archived: 'مؤرشفة' };
    return (
      labels[value] ||
      APPLICATION_STATUS_LABELS[value as ApplicationStatus] ||
      'حالة غير معروفة'
    );
  }
  if (field === 'statusOfJudgment' && typeof value === 'string') {
    const labels: Record<string, string> = {
      'قيد المراجعة': 'قيد المراجعة',
      مقبول: 'مقبول',
      مرفوض: 'مرفوض',
      مستبدل: 'مستبدل',
    };
    return labels[value] || 'حكم تحكيم غير معروف';
  }
  if (typeof value === 'boolean') {
    if (field === 'visibleToApplicant') return value ? 'صاحب الطلب والإدارة' : 'الإدارة فقط';
    if (field === 'notifyApplicant') return value ? 'يُشعَر' : 'بدون إشعار';
    if (field === 'notifyJudge') return value ? 'يُشعَر' : 'بدون إشعار';
    return value ? 'نشط' : 'غير نشط';
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return formatDdMmYyyyTime(value);
  }
  if (typeof value === 'object') {
    const compact = formatObjectValue(value);
    return compact || 'قيمة مركّبة';
  }
  if (typeof value === 'string') {
    // نص عربي (حكم/ملاحظة/سبب) أو كود/رقم لاتيني يمر كما هو؛
    // أي enum لاتيني خام آخر لا يصل للشاشة.
    if (/[؀-ۿ]/.test(value)) return value;
    return /\d/.test(value) ? value : 'قيمة غير معروفة';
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
