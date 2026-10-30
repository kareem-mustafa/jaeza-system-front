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

describe('human superiority form - conditional researchAuthors', () => {
  let component: HumanSuperiorityApplicationFormComponent;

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

    const fixture = TestBed.createComponent(HumanSuperiorityApplicationFormComponent);
    component = fixture.componentInstance;
  });

  it('وحيد without authors => valid', () => {
    const g = (component as any).entries.at(0);
    g.patchValue({ researcherRole: 'وحيد', researchAuthors: [] }, { emitEvent: false });
    const errors = (component as any).validateHumanForm('submit') as { path: string }[];
    const paths = errors.map((e) => e.path);
    expect(paths).not.toContain('internationalResearchEvaluation.0.researchAuthors');
  });

  it('مراسل without authors => invalid', () => {
    const g = (component as any).entries.at(0);
    g.patchValue({ researcherRole: 'مراسل', researchAuthors: [] }, { emitEvent: false });
    const errors = (component as any).validateHumanForm('submit') as { path: string }[];
    const paths = errors.map((e) => e.path);
    expect(paths).toContain('internationalResearchEvaluation.0.researchAuthors');
  });

  it('مراسل with author => valid', () => {
    const g = (component as any).entries.at(0);
    g.patchValue({ researcherRole: 'مراسل', researchAuthors: ['author1'] }, { emitEvent: false });
    const errors = (component as any).validateHumanForm('submit') as { path: string }[];
    const paths = errors.map((e) => e.path);
    expect(paths).not.toContain('internationalResearchEvaluation.0.researchAuthors');
  });
});
