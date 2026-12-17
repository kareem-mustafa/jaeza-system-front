// app.module.ts
import { NgModule, LOCALE_ID, ErrorHandler, APP_INITIALIZER } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { CommonModule, registerLocaleData } from '@angular/common';
import { HttpClientModule, HTTP_INTERCEPTORS } from '@angular/common/http';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';

import localeAr from '@angular/common/locales/ar-EG';

registerLocaleData(localeAr, 'ar-EG');

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { SignInComponent } from './auth/sign-in/sign-in.component';
import { SignUpComponent } from './auth/sign-up/sign-up.component';
import { ForgotPasswordComponent } from './auth/forgot-password/forgot-password.component';
import { LandingComponent } from './landing/landing.component';
import { HelpComponent } from './help/help.component';
import { TeamComponent } from './team/team.component';
import { PublicHeaderComponent } from './shared/public-header/public-header.component';
import { PublicFooterComponent } from './shared/public-footer/public-footer.component';
import { TeamSectionComponent } from './shared/team-section/team-section.component';

import { AuthInterceptor } from './core/interceptors/auth.interceptor';
import { GlobalErrorInterceptor } from './core/interceptors/global-error.interceptor';
import { GlobalErrorHandler } from './core/handlers/global-error.handler';
import { AuthService } from './core/services/auth.service';
import { FormRulesService } from './core/services/form-rules.service';
import { getUserErrorMessage } from './core/utils/user-error-message';
import { SelectAwardComponent } from './components/select-award/select-award.component';
import { SelectSectorComponent } from './components/select-sector/select-sector.component';
import { SelectPrizeComponent } from './components/select-prize/select-prize.component';
import { SidebarComponent } from './components/sidebar/sidebar.component';
import { UsersManagementComponent } from './management/users-management/users-management.component';
import { PrizesManagementComponent } from './management/prizes-management/prizes-management.component';
import { CategoriesManagementComponent } from './management/categories-management/categories-management.component';
import { CollegeDepartmentManagementComponent } from './management/college-department-management/college-department-management.component';
import { AwardsManagementComponent } from './management/awards-management/awards-management.component';
import { ExceptionsLandingComponent } from './exceptions/exceptions-landing/exceptions-landing.component';
import { EligibilityComponent } from './exceptions/eligibility/eligibility.component';
import { ExceptionEvaluationsComponent } from './exceptions/exception-evaluations/exception-evaluations.component';
import { ExceptionEvaluationDetailComponent } from './exceptions/exception-evaluation-detail/exception-evaluation-detail.component';
import { ExceptionNotesComponent } from './exceptions/exception-notes/exception-notes.component';
import { ExceptionApplicationsComponent } from './exceptions/exception-applications/exception-applications.component';
import { ExceptionApplicationHistoryComponent } from './exceptions/exception-application-history/exception-application-history.component';
import { ExceptionHistoryTableComponent } from './exceptions/exception-history-table/exception-history-table.component';
import { AdminDashboardComponent } from './Admin/admin-dashboard.component';
import { SupervisorDashboardComponent } from './supervisor/supervisor-dashboard.component';
import { JudgeDashboardComponent } from './judge/judge-dashboard/judge-dashboard.component';
import { ApplicantDashboardComponent } from './applicant/applicant-dashboard.component';
import { NavBarComponent } from './components/nav-bar/nav-bar.component';
import { ProfilesComponent } from './shared/profiles/profiles.component';
import { NotificationComponent } from './components/notification/notification.component';
// import { PwaInstallComponent } from './components/pwa-install/pwa-install.component'; // PWA مُعطّل
import { AttachmentPreviewComponent } from './components/attachment-preview/attachment-preview.component';
import { ToggleSwitchComponent } from './components/toggle-switch/toggle-switch.component';
import { NotificationsComponent } from './shared/notifications/notifications.component';
import { ApplicationListComponent } from './scientific-publishing/application-list/application-list.component';
// import { ServiceWorkerModule } from '@angular/service-worker'; // PWA مُعطّل
import { ToastrModule } from 'ngx-toastr';
import { environment } from './environments/environment';
import { ReportsComponent } from './shared/reports/reports.component';
import { NotFoundComponent } from './shared/not-found/not-found.component';
import { ForbiddenComponent } from './shared/forbidden/forbidden.component';
import { PageSpinnerComponent } from './shared/ui/page-spinner/page-spinner.component';
import { EmptyStateComponent } from './shared/ui/empty-state/empty-state.component';
import { PaginationComponent } from './shared/ui/pagination/pagination.component';
import { ModalComponent } from './shared/ui/modal/modal.component';
import { ConfirmDialogComponent } from './shared/ui/confirm-dialog/confirm-dialog.component';
import { ErrorSummaryComponent } from './shared/ui/error-summary/error-summary.component';
import { FieldErrorsComponent } from './shared/ui/field-errors/field-errors.component';
import { StatusBadgeComponent } from './shared/ui/status-badge/status-badge.component';
import { PageLayoutComponent } from './shared/ui/page-layout/page-layout.component';
import { GrievanceListComponent } from './scientific-publishing/grievance-list/grievance-list.component';
import { GrievanceSubmitComponent } from './scientific-publishing/grievance-submit/grievance-submit.component';
import { UploadSignedReportComponent } from './shared/ui/upload-signed-report/upload-signed-report.component';
import { StepperComponent } from './shared/ui/stepper/stepper.component';
import { FileItemComponent } from './shared/ui/file-item/file-item.component';
import { MyApplicationCardComponent } from './shared/ui/my-application-card/my-application-card.component';
import { JudgeAssignmentCardComponent } from './shared/ui/judge-assignment-card/judge-assignment-card.component';
import { AwardCardComponent } from './shared/ui/award-card/award-card.component';
import { ApplicantInfoCardComponent } from './shared/ui/applicant-info-card/applicant-info-card.component';
import { JudgeApplicationCardComponent } from './shared/ui/judge-application-card/judge-application-card.component';
import { AttachmentCardComponent } from './shared/ui/attachment-card/attachment-card.component';
import { AwardFileRowComponent } from './shared/ui/award-file-row/award-file-row.component';
import { AwardResearchCardComponent } from './shared/ui/award-research-card/award-research-card.component';
import { ReferenceCodeComponent } from './shared/ui/reference-code/reference-code.component';
import { AwardFormHeaderComponent } from './shared/ui/award-form/award-form-header.component';
import { AwardFormSectionComponent } from './shared/ui/award-form/award-form-section.component';
import { FieldScoreHintComponent } from './shared/ui/award-form/field-score-hint.component';
import { AwardScoringGuideComponent } from './shared/ui/award-scoring-guide/award-scoring-guide.component';
import { SearchableSelectComponent } from './shared/ui/searchable-select/searchable-select.component';
import { ApplicantNotesComponent } from './shared/ui/applicant-notes/applicant-notes.component';
import { ExcHeaderComponent } from './exceptions/shared/exc-header.component';
import { ExcStatCardsComponent } from './exceptions/shared/exc-stat-cards.component';
import { ExcSearchComponent } from './exceptions/shared/exc-search.component';
import { ExcHistoryModalComponent } from './exceptions/shared/exc-history-modal.component';
import { ExcFinishModalComponent } from './exceptions/shared/exc-finish-modal.component';
import { ClickOutsideDirective } from './shared/ui/directives/click-outside.directive';
import { DisabledReasonDirective } from './shared/ui/directives/disabled-reason.directive';
import { ModalOverlayDirective } from './shared/ui/directives/modal-overlay.directive';

// Superiority feature (isolated)
import { SuperiorityListComponent } from './superiority/superiority-list/superiority-list.component';
import { SuperiorityMyApplicationsComponent } from './superiority/superiority-my-applications/superiority-my-applications.component';
import { SuperiorityJudgeApplicationsComponent } from './superiority/superiority-judge-applications/superiority-judge-applications.component';
import { SuperiorityApplicationDetailsComponent } from './superiority/superiority-application-details/superiority-application-details.component';
import { SuperiorityEvaluationComponent } from './superiority/superiority-evaluation/superiority-evaluation.component';
import { ResearchEvaluationRowsComponent } from './core/award-form/research-evaluation-rows.component';
import { AssignedApplicationsComponent } from './judge/assigned-applications/assigned-applications.component';
import { SuperiorityApplicationFormComponent } from './superiority/superiority-application-form/superiority-application-form.component';

// ✅ Superiority Human feature (القطاع الإنساني)
import { HumanSuperiorityApplicationFormComponent } from './superiority-human/superiority-human-application-form/human-superiority-application-form.component';
import { HumanSuperiorityMyApplicationsComponent } from './superiority-human/superiority-human-my-applications/human-superiority-my-applications.component';
import { HumanSuperiorityListComponent } from './superiority-human/superiority-human-list/human-superiority-list.component';
import { HumanSuperiorityApplicationDetailsComponent } from './superiority-human/superiority-human-application-details/human-superiority-application-details.component';
import { HumanSuperiorityJudgeApplicationsComponent } from './superiority-human/superiority-human-judge-applications/human-superiority-judge-applications.component';
import { HumanSuperiorityEvaluationComponent } from './superiority-human/superiority-human-evaluation/human-superiority-evaluation.component';

// ✅ Human Appreciation feature (جائزة الجامعة التقديرية — القطاع الإنساني)
import { HumanAppreciationApplicationFormComponent } from './appreciation-human/appreciation-human-application-form/appreciation-human-application-form.component';
import { HumanAppreciationMyApplicationsComponent } from './appreciation-human/appreciation-human-my-applications/appreciation-human-my-applications.component';
import { HumanAppreciationListComponent } from './appreciation-human/appreciation-human-list/appreciation-human-list.component';
import { HumanAppreciationApplicationDetailsComponent } from './appreciation-human/appreciation-human-application-details/appreciation-human-application-details.component';
import { HumanAppreciationJudgeApplicationsComponent } from './appreciation-human/appreciation-human-judge-applications/appreciation-human-judge-applications.component';
import { HumanAppreciationEvaluationComponent } from './appreciation-human/appreciation-human-evaluation/appreciation-human-evaluation.component';

// ✅ Human Encouraging feature (جائزة الجامعة التشجيعية — القطاع الإنساني)
import { HumanEncouragingApplicationFormComponent } from './encouraging-human/encouraging-human-application-form/encouraging-human-application-form.component';
import { HumanEncouragingMyApplicationsComponent } from './encouraging-human/encouraging-human-my-applications/encouraging-human-my-applications.component';
import { HumanEncouragingListComponent } from './encouraging-human/encouraging-human-list/encouraging-human-list.component';
import { HumanEncouragingApplicationDetailsComponent } from './encouraging-human/encouraging-human-application-details/encouraging-human-application-details.component';
import { HumanEncouragingJudgeApplicationsComponent } from './encouraging-human/encouraging-human-judge-applications/encouraging-human-judge-applications.component';
import { HumanEncouragingEvaluationComponent } from './encouraging-human/encouraging-human-evaluation/encouraging-human-evaluation.component';

// ✅ Appreciation feature (جائزة الجامعة التقديرية)
import { AppreciationListComponent } from './appreciation/appreciation-list/appreciation-list.component';
import { AppreciationMyApplicationsComponent } from './appreciation/appreciation-my-applications/appreciation-my-applications.component';
import { AppreciationJudgeApplicationsComponent } from './appreciation/appreciation-judge-applications/appreciation-judge-applications.component';
import { AppreciationApplicationDetailsComponent } from './appreciation/appreciation-application-details/appreciation-application-details.component';
import { AppreciationApplicationFormComponent } from './appreciation/appreciation-application-form/appreciation-application-form.component';
import { AppreciationEvaluationComponent } from './appreciation/appreciation-evaluation/appreciation-evaluation.component';

// ✅ Encouraging feature (جائزة الجامعة التشجيعية)
import { EncouragingListComponent } from './encouraging/encouraging-list/encouraging-list.component';
import { EncouragingMyApplicationsComponent } from './encouraging/encouraging-my-applications/encouraging-my-applications.component';
import { EncouragingJudgeApplicationsComponent } from './encouraging/encouraging-judge-applications/encouraging-judge-applications.component';
import { EncouragingApplicationDetailsComponent } from './encouraging/encouraging-application-details/encouraging-application-details.component';
import { EncouragingApplicationFormComponent } from './encouraging/encouraging-application-form/encouraging-application-form.component';
import { EncouragingEvaluationComponent } from './encouraging/encouraging-evaluation/encouraging-evaluation.component';

// ✅ لوحة المحكّم الرابع — مكوّن مشترك بين الجوائز
import { FourthJudgePanelComponent } from './shared/fourth-judge/fourth-judge-panel.component';

// Prize screens (shared across roles)
import { PrizeApplicationDetailsComponent } from './scientific-publishing/application-details/application-details.component';
import { PrizeAwardDetailsComponent } from './scientific-publishing/award-details/award-details.component';
import { PrizeMyApplicationsComponent } from './scientific-publishing/my-applications/my-applications.component';
import { PrizeScientificPublishingComponent } from './scientific-publishing/scientific-publishing/scientific-publishing.component';
import { ScientificJudgeApplicationsComponent } from './scientific-publishing/scientific-judge-applications/scientific-judge-applications.component';


@NgModule({
  declarations: [
    AppComponent,
    SignInComponent,
    SignUpComponent,
    ForgotPasswordComponent,
    LandingComponent,
    HelpComponent,
    TeamComponent,
    PublicHeaderComponent,
    PublicFooterComponent,
    TeamSectionComponent,
    SelectAwardComponent,
    SelectSectorComponent,
    SelectPrizeComponent,
    SidebarComponent,
    UsersManagementComponent,
    PrizesManagementComponent,
    CategoriesManagementComponent,
    CollegeDepartmentManagementComponent,
    AwardsManagementComponent,
    AdminDashboardComponent,
    SupervisorDashboardComponent,
    JudgeDashboardComponent,
    ApplicantDashboardComponent,
    NavBarComponent,
    ProfilesComponent,
    NotificationComponent,
    // PwaInstallComponent, // PWA مُعطّل
    AttachmentPreviewComponent,
    ToggleSwitchComponent,
    ApplicationListComponent,
    PrizeApplicationDetailsComponent,
    PrizeAwardDetailsComponent,
    PrizeMyApplicationsComponent,
    PrizeScientificPublishingComponent,
    ScientificJudgeApplicationsComponent,
    ReportsComponent,
    NotificationsComponent,
    NotFoundComponent,
    ForbiddenComponent,
    PageSpinnerComponent,
    EmptyStateComponent,
    PaginationComponent,
    ModalComponent,
    ConfirmDialogComponent,
    ErrorSummaryComponent,
    FieldErrorsComponent,
    StatusBadgeComponent,
    PageLayoutComponent,
    GrievanceListComponent,
    GrievanceSubmitComponent,
    UploadSignedReportComponent,
    StepperComponent,
    FileItemComponent,
    MyApplicationCardComponent,
    JudgeAssignmentCardComponent,
    AwardCardComponent,
    ApplicantInfoCardComponent,
    JudgeApplicationCardComponent,
    AttachmentCardComponent,
    AwardFileRowComponent,
    AwardResearchCardComponent,
    ReferenceCodeComponent,
    AwardFormHeaderComponent,
    AwardFormSectionComponent,
    FieldScoreHintComponent,
    AwardScoringGuideComponent,
    SearchableSelectComponent,
    ApplicantNotesComponent,

    // Superiority (القطاع العلمي)
    SuperiorityListComponent,
    SuperiorityMyApplicationsComponent,
    SuperiorityJudgeApplicationsComponent,
    SuperiorityApplicationDetailsComponent,
    SuperiorityEvaluationComponent,
    AssignedApplicationsComponent,
    SuperiorityApplicationFormComponent,

    // ✅ Superiority Human (القطاع الإنساني)
    HumanSuperiorityApplicationFormComponent,
    HumanSuperiorityMyApplicationsComponent,
    HumanSuperiorityListComponent,
    HumanSuperiorityApplicationDetailsComponent,
    HumanSuperiorityJudgeApplicationsComponent,
    HumanSuperiorityEvaluationComponent,
    HumanAppreciationApplicationFormComponent,
    HumanAppreciationMyApplicationsComponent,
    HumanAppreciationListComponent,
    HumanAppreciationApplicationDetailsComponent,
    HumanAppreciationJudgeApplicationsComponent,
    HumanAppreciationEvaluationComponent,
    HumanEncouragingApplicationFormComponent,
    HumanEncouragingMyApplicationsComponent,
    HumanEncouragingListComponent,
    HumanEncouragingApplicationDetailsComponent,
    HumanEncouragingJudgeApplicationsComponent,
    HumanEncouragingEvaluationComponent,

    // ✅ Appreciation (جائزة الجامعة التقديرية)
    AppreciationListComponent,
    AppreciationMyApplicationsComponent,
    AppreciationJudgeApplicationsComponent,
    AppreciationApplicationDetailsComponent,
    AppreciationApplicationFormComponent,
    AppreciationEvaluationComponent,

    // ✅ Encouraging (جائزة الجامعة التشجيعية)
    EncouragingListComponent,
    EncouragingMyApplicationsComponent,
    EncouragingJudgeApplicationsComponent,
    EncouragingApplicationDetailsComponent,
    EncouragingApplicationFormComponent,
    EncouragingEvaluationComponent,

    // ✅ المحكّم الرابع (مشترك بين الجوائز الست)
    FourthJudgePanelComponent,

    // ✅ التعديلات الاستثنائية (admin/supervisor)
    ExceptionsLandingComponent,
    EligibilityComponent,
    ExceptionEvaluationsComponent,
    ExceptionEvaluationDetailComponent,
    ExceptionNotesComponent,
    ExceptionApplicationsComponent,
    ExceptionApplicationHistoryComponent,
    ExceptionHistoryTableComponent,
    ExcHeaderComponent,
    ExcStatCardsComponent,
    ExcSearchComponent,
    ExcHistoryModalComponent,
    ExcFinishModalComponent,

    // حلول موحّدة: إغلاق خارجي/Escape، سبب تعطيل الزر، حماية النوافذ اليدوية
    ClickOutsideDirective,
    DisabledReasonDirective,
    ModalOverlayDirective,
  ],
  imports: [
    BrowserModule,
    BrowserAnimationsModule,
    CommonModule,
    ResearchEvaluationRowsComponent,
    AppRoutingModule,
    HttpClientModule,
    ToastrModule.forRoot({
      positionClass: 'toast-top-end',
      closeButton: true,
      progressBar: true,
      preventDuplicates: false,
      newestOnTop: true,
      timeOut: 7000,
      easeTime: 0,
      maxOpened: 3,
      autoDismiss: false,
      tapToDismiss: true,
    }),
    FormsModule,
    ReactiveFormsModule,
//     ServiceWorkerModule.register('ngsw-worker.js', {
//       enabled: environment.production,
//       registrationStrategy: 'registerWhenStable:30000',
//     }),
  ],
  providers: [
    AuthService,
    {
      provide: APP_INITIALIZER,
      useFactory: (formRules: FormRulesService) => () =>
        formRules.load().catch((err) => {
          // رسالة مقروءة فقط — لا يُطبع كائن الخطأ (HttpErrorResponse) أبدًا.
          console.error(
            getUserErrorMessage(err, 'تعذّر تحميل قواعد الفورمات من الباك'),
          );
        }),
      deps: [FormRulesService],
      multi: true,
    },
    {
      provide: HTTP_INTERCEPTORS,
      useClass: AuthInterceptor,
      multi: true,
    },
    {
      provide: HTTP_INTERCEPTORS,
      useClass: GlobalErrorInterceptor,
      multi: true,
    },
    {
      provide: ErrorHandler,
      useClass: GlobalErrorHandler,
    },
    {
      provide: LOCALE_ID,
      useValue: 'ar-EG',
    },
  ],
  bootstrap: [AppComponent],
})
export class AppModule {}
