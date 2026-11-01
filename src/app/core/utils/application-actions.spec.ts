import {
  ACTION_REASONS,
  buildAllowedActions,
} from './application-actions';

describe('buildAllowedActions (الإجراءات المسموحة على الطلب)', () => {
  describe('إنشاء التقرير', () => {
    it('المحكّم: مسموح فقط بعد إنهاء تقييمه', () => {
      const finished = buildAllowedActions({
        role: 'judge',
        judgeProgress: 'finished',
        totalJudges: 3,
        finishedJudges: 1,
      });
      expect(finished.canGenerateReport.allowed).toBeTrue();
      expect(finished.canGenerateReport.reason).toBe('');

      const inProgress = buildAllowedActions({
        role: 'judge',
        judgeProgress: 'started',
        totalJudges: 3,
        finishedJudges: 0,
      });
      expect(inProgress.canGenerateReport.allowed).toBeFalse();
      expect(inProgress.canGenerateReport.reason).toBe(
        ACTION_REASONS.judgeMustFinish
      );
      expect(inProgress.canGenerateReport.reason).toBe('يلزم إنهاء التحكيم أولًا');
    });

    it('رئيس اللجنة: مسموح فقط بعد إنهاء جميع المحكمين', () => {
      const waiting = buildAllowedActions({
        role: 'supervisor',
        totalJudges: 3,
        finishedJudges: 2,
      });
      expect(waiting.canGenerateReport.allowed).toBeFalse();
      expect(waiting.canGenerateReport.reason).toBe(
        ACTION_REASONS.supervisorWaiting
      );
      expect(waiting.canGenerateReport.reason).toBe(
        'ما زال هناك محكّمون لم ينهوا تقييمهم'
      );

      const done = buildAllowedActions({
        role: 'supervisor',
        totalJudges: 3,
        finishedJudges: 3,
      });
      expect(done.canGenerateReport.allowed).toBeTrue();
    });
  });

  describe('بدء / إنهاء التحكيم', () => {
    it('البدء متاح قبل البدء فقط', () => {
      const before = buildAllowedActions({ role: 'judge', judgeProgress: 'not_started' });
      expect(before.canStartJudging.allowed).toBeTrue();
      expect(before.canFinishJudging.allowed).toBeFalse();
      expect(before.canFinishJudging.reason).toBe(ACTION_REASONS.notStartedYet);

      const during = buildAllowedActions({ role: 'judge', judgeProgress: 'started' });
      expect(during.canStartJudging.allowed).toBeFalse();
      expect(during.canStartJudging.reason).toBe(ACTION_REASONS.alreadyStarted);
      expect(during.canFinishJudging.allowed).toBeTrue();

      const after = buildAllowedActions({ role: 'judge', judgeProgress: 'finished' });
      expect(after.canStartJudging.allowed).toBeFalse();
      expect(after.canFinishJudging.allowed).toBeFalse();
      expect(after.canFinishJudging.reason).toBe(ACTION_REASONS.alreadyFinished);
    });

    it('غير المحكّم ميقدرش يبدأ أو ينهي', () => {
      const supervisor = buildAllowedActions({ role: 'supervisor' });
      expect(supervisor.canStartJudging.allowed).toBeFalse();
      expect(supervisor.canFinishJudging.allowed).toBeFalse();
      expect(supervisor.canStartJudging.reason).toBe(ACTION_REASONS.notJudge);
    });
  });

  describe('التعديل', () => {
    it('مقفول بعد بدء التحكيم مع رسالة واضحة', () => {
      const locked = buildAllowedActions({ role: 'judge', locked: true });
      expect(locked.canEdit.allowed).toBeFalse();
      expect(locked.canEdit.reason).toBe(ACTION_REASONS.lockedForEdit);
      expect(locked.canEdit.reason).toBe('لا يمكن التعديل بعد بدء التحكيم');
    });

    it('مسموح إذا كان الطلب غير مقفول', () => {
      const open = buildAllowedActions({ role: 'applicant', locked: false });
      expect(open.canEdit.allowed).toBeTrue();
    });
  });

  describe('عرض / حذف التقارير', () => {
    it('المحكّم ورئيس اللجنة فقط', () => {
      expect(
        buildAllowedActions({ role: 'judge' }).canViewReports.allowed
      ).toBeTrue();
      expect(
        buildAllowedActions({ role: 'supervisor' }).canDeleteReports.allowed
      ).toBeTrue();
      expect(
        buildAllowedActions({ role: 'applicant' }).canViewReports.allowed
      ).toBeFalse();
    });
  });
});
