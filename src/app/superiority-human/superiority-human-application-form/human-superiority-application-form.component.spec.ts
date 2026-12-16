import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject } from 'rxjs';

import { AuthService } from '../../core/services/auth.service';
import { SuperiorityHumanService } from '../services/superiority-human.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { FormRulesService } from '../../core/services/form-rules.service';
import { loadFormRules } from '../../core/services/form-rules.test-helpers';
import { HumanSuperiorityApplicationFormComponent } from './human-superiority-application-form.component';

describe('human award form - validation', () => {
  let component: HumanSuperiorityApplicationFormComponent;
  let rules: FormRulesService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        {
          provide: Router,
          useValue: { navigateByUrl: () => Promise.resolve(true), navigate: () => Promise.resolve(true) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: {}, queryParamMap: { get: () => null } },
            paramMap: new Subject(),
            queryParamMap: new Subject(),
          },
        },
        { provide: AuthService, useValue: { getCurrentUser: () => ({ id: 'u1', role: 'applicant', fullName: 'u' }) } },
        { provide: SuperiorityHumanService, useValue: { createApplication: () => of({ _id: 'app1' }), updateApplication: () => of({ _id: 'app1' }), getApplication: () => of(null) } },
        { provide: NotificationService, useValue: { showSuccess: () => undefined, showError: () => undefined } },
        { provide: ConfirmationService, useValue: { confirm: () => Promise.resolve(true), confirmAction: () => Promise.resolve(true) } },
        { provide: FileService, useValue: {} },
        { provide: AttachmentPreviewService, useValue: { open: () => undefined } },
      ],
    });
    TestBed.overrideComponent(HumanSuperiorityApplicationFormComponent, { set: { template: '' } });
    await loadFormRules();
    rules = TestBed.inject(FormRulesService);

    const fixture = TestBed.createComponent(HumanSuperiorityApplicationFormComponent);
    component = fixture.componentInstance;
  });




  it('نموذج التفوق للقطاع الإنساني: غياب الدور أو الربع لا يزال خطأ مطلوبًا', () => {
    const g = (component as any).entries.at(0);
    g.patchValue({ researcherRole: null, quartile: null }, { emitEvent: false });

    const paths = rules
      .validateForm('superiorityHuman', component.form)
      .map((error) => error.path);

    expect(paths).toContain('internationalResearchEvaluation.0.researcherRole');
    expect(paths).toContain('internationalResearchEvaluation.0.quartile');
  });

  it('نموذج التفوق للقطاع الإنساني: يحتفظ بعلامات الإلزام والتلميحات لحقول Human V2', () => {
    expect(rules.maxEntries('superiorityHuman')).toBe(5); // حد الأبحاث الدولية في الاستمارة الجديدة

    for (const field of [
      'isSpecialized',
      'councilRatingBand',
      'quartile',
      'researcherRole',
    ]) {
      expect(component.isEntryRequired(field))
        .withContext(`الحقل ${field} يجب أن يظل إلزاميًا في نموذج التفوق للقطاع الإنساني`)
        .toBeTrue();
    }

    for (const field of ['councilRatingBand', 'quartile', 'researcherRole']) {
      expect(rules.hint('superiorityHuman', `internationalResearchEvaluation.*.${field}`))
        .withContext(`الحقل ${field} يجب أن يحتفظ بتلميحه`)
        .toBeTruthy();
    }

    expect(rules.hint('superiorityHuman', 'internationalResearchEvaluation.*.quartile')).toBeTruthy();
  });


  it('زر الحفظ والإرسال لا يتفعّلان قبل استكمال البيانات المطلوبة والإقرار', () => {
    component.form.patchValue({ awardId: '66a1b2c3d4e5f60718293a4b' });

    expect(component.canSaveDraft).toBeFalse();
    expect(component.canSubmitFinal).toBeFalse();

    component.declarationAccepted = true;
    expect(component.canSaveDraft).toBeFalse();
    expect(component.canSubmitFinal).toBeFalse();
  });

});
