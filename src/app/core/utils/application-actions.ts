/**
 * الإجراءات المسموحة على الطلب + سبب منع كل إجراء.
 *
 * المصدر واحد لكل الصفحات (نشر علمي + تفوق)، والصفحات بتقرأ منه
 * حالة كل زرار: مسموح / ممنوع + السبب (بيتعرض كـtooltip).
 *
 * القواعد:
 *  - التعديل: مقفول بعد بدء التحكيم (APPLICATION_LOCKED من الباك).
 *  - إنشاء التقرير:
 *      · المحكّم: لازم يخلّص تحكيمه الأول.
 *      · رئيس اللجنة: لازم كل المحكّمين يخلّصوا.
 *  - بدء/إنهاء التحكيم: حسب حالة تقدّم المحكّم (judgeProgress).
 */

export interface ActionGate {
  /** مسموح الإجراء ولا لأ. */
  allowed: boolean;
  /** سبب المنع (فاضي لو مسموح). */
  reason: string;
}

export interface ApplicationActions {
  canEdit: ActionGate;
  canGenerateReport: ActionGate;
  canStartJudging: ActionGate;
  canFinishJudging: ActionGate;
  canViewReports: ActionGate;
  canDeleteReports: ActionGate;
}

export type UserRoleKey = 'applicant' | 'judge' | 'supervisor' | 'admin';

export interface AllowedActionsInput {
  role: UserRoleKey | string;
  /** حالة تقدّم المحكّم الحالي (من judgeProgress في الباك). */
  judgeProgress?: string | null;
  /** عدد المحكّمين الكلي. */
  totalJudges?: number;
  /** عدد المحكّمين اللي خلّصوا تحكيمهم. */
  finishedJudges?: number;
  /** هل التعديل مقفول على هذا المستخدم (صاحب الطلب بعد بدء المراجعة). */
  locked?: boolean;
  /** سبب قفل التعديل (بيحسبه الطالب حسب الحالة). */
  lockedReason?: string;
  /** هل الدور يسمح بالتعديل أصلًا (قبل اعتبار القفل). */
  editable?: boolean;
}

const ALLOWED: ActionGate = { allowed: true, reason: '' };
const denied = (reason: string): ActionGate => ({ allowed: false, reason });

/* أسباب المنع — نص واحد لكل حالة عشان ميتكررش */
export const ACTION_REASONS = {
  lockedForEdit: 'لا يمكن التعديل بعد بدء التحكيم',
  draftOwnerOnly: 'الطلب في المسودة — يعدّله صاحب الطلب فقط',
  judgeMustFinish: 'لازم تنهي التحكيم الأول',
  supervisorWaiting: 'لسه في محكّمين مخلّصوش التحكيم',
  alreadyStarted: 'التحكيم بدأ بالفعل',
  notStartedYet: 'التحكيم لسه مبدأش',
  alreadyFinished: 'التحكيم انتهى بالفعل',
  notJudge: 'الإجراء ده للمحكّمين بس',
  notManager: 'الإجراء ده لرئيس اللجنة بس',
};

export const buildAllowedActions = (
  input: AllowedActionsInput
): ApplicationActions => {
  const role = input.role;
  const progress = input.judgeProgress || 'not_started';
  const total = input.totalJudges ?? 0;
  const finished = input.finishedJudges ?? 0;
  const isJudge = role === 'judge';
  const isManager = role === 'supervisor' || role === 'admin';

  /* ── التعديل ── */
  const canEdit: ActionGate = input.locked
    ? denied(input.lockedReason || ACTION_REASONS.lockedForEdit)
    : input.editable === false
      ? denied(ACTION_REASONS.notManager)
      : ALLOWED;

  /* ── إنشاء التقرير ── */
  let canGenerateReport: ActionGate;
  if (isJudge) {
    canGenerateReport =
      progress === 'finished'
        ? ALLOWED
        : denied(ACTION_REASONS.judgeMustFinish);
  } else if (isManager) {
    canGenerateReport =
      total > 0 && finished >= total
        ? ALLOWED
        : denied(ACTION_REASONS.supervisorWaiting);
  } else {
    canGenerateReport = denied(ACTION_REASONS.notManager);
  }

  /* ── بدء / إنهاء التحكيم ── */
  const canStartJudging: ActionGate = !isJudge
    ? denied(ACTION_REASONS.notJudge)
    : progress === 'not_started'
      ? ALLOWED
      : denied(
          progress === 'started'
            ? ACTION_REASONS.alreadyStarted
            : ACTION_REASONS.alreadyFinished
        );

  const canFinishJudging: ActionGate = !isJudge
    ? denied(ACTION_REASONS.notJudge)
    : progress === 'started'
      ? ALLOWED
      : denied(
          progress === 'not_started'
            ? ACTION_REASONS.notStartedYet
            : ACTION_REASONS.alreadyFinished
        );

  /* ── عرض / حذف التقارير ── */
  const canViewReports: ActionGate =
    isJudge || isManager ? ALLOWED : denied(ACTION_REASONS.notManager);

  const canDeleteReports: ActionGate = isJudge || isManager
    ? ALLOWED
    : denied(ACTION_REASONS.notManager);

  return {
    canEdit,
    canGenerateReport,
    canStartJudging,
    canFinishJudging,
    canViewReports,
    canDeleteReports,
  };
};
