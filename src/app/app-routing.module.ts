import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

// Auth
import { SignInComponent } from './auth/sign-in/sign-in.component';
import { SignUpComponent } from './auth/sign-up/sign-up.component';
import { ForgotPasswordComponent } from './auth/forgot-password/forgot-password.component';
import { LandingComponent } from './landing/landing.component';
import { HelpComponent } from './help/help.component';
import { TeamComponent } from './team/team.component';

// Applicant
import { SelectAwardComponent } from './components/select-award/select-award.component';
import { SelectPrizeComponent } from './components/select-prize/select-prize.component';
import { SelectSectorComponent } from './components/select-sector/select-sector.component';
import { ApplicantDashboardComponent } from './applicant/applicant-dashboard.component';
import { ProfilesComponent } from './shared/profiles/profiles.component';
import { NotificationsComponent } from './shared/notifications/notifications.component';

// Prize screens (مشتركة بين الأدوار) — scientific-publishing
import { PrizeApplicationDetailsComponent } from './scientific-publishing/application-details/application-details.component';
import { PrizeAwardDetailsComponent } from './scientific-publishing/award-details/award-details.component';
import { PrizeMyApplicationsComponent } from './scientific-publishing/my-applications/my-applications.component';
import { PrizeScientificPublishingComponent } from './scientific-publishing/scientific-publishing/scientific-publishing.component';
import { ScientificJudgeApplicationsComponent } from './scientific-publishing/scientific-judge-applications/scientific-judge-applications.component';

// Superiority feature (isolated — right after scientific-publishing)
import { SuperiorityListComponent } from './superiority/superiority-list/superiority-list.component';
import { SuperiorityMyApplicationsComponent } from './superiority/superiority-my-applications/superiority-my-applications.component';
import { SuperiorityApplicationDetailsComponent } from './superiority/superiority-application-details/superiority-application-details.component';
import { SuperiorityEvaluationComponent } from './superiority/superiority-evaluation/superiority-evaluation.component';
import { AssignedApplicationsComponent } from './judge/assigned-applications/assigned-applications.component';
import { SuperiorityJudgeApplicationsComponent } from './superiority/superiority-judge-applications/superiority-judge-applications.component';
import { SuperiorityApplicationFormComponent } from './superiority/superiority-application-form/superiority-application-form.component';

// ✅ Superiority Human feature (قطاع العلوم الإنسانية)
import { HumanSuperiorityApplicationFormComponent } from './superiority-human/superiority-human-application-form/human-superiority-application-form.component';
import { HumanSuperiorityApplicationDetailsComponent } from './superiority-human/superiority-human-application-details/human-superiority-application-details.component';
import { HumanSuperiorityListComponent } from './superiority-human/superiority-human-list/human-superiority-list.component';
import { HumanSuperiorityMyApplicationsComponent } from './superiority-human/superiority-human-my-applications/human-superiority-my-applications.component';
import { HumanSuperiorityJudgeApplicationsComponent } from './superiority-human/superiority-human-judge-applications/human-superiority-judge-applications.component';
import { HumanSuperiorityEvaluationComponent } from './superiority-human/superiority-human-evaluation/human-superiority-evaluation.component';

// ✅ Human Appreciation feature (جائزة الجامعة التقديرية — القطاع الإنساني والتربوي والتجاري)
import { HumanAppreciationApplicationFormComponent } from './appreciation-human/appreciation-human-application-form/appreciation-human-application-form.component';
import { HumanAppreciationApplicationDetailsComponent } from './appreciation-human/appreciation-human-application-details/appreciation-human-application-details.component';
import { HumanAppreciationListComponent } from './appreciation-human/appreciation-human-list/appreciation-human-list.component';
import { HumanAppreciationMyApplicationsComponent } from './appreciation-human/appreciation-human-my-applications/appreciation-human-my-applications.component';
import { HumanAppreciationJudgeApplicationsComponent } from './appreciation-human/appreciation-human-judge-applications/appreciation-human-judge-applications.component';
import { HumanAppreciationEvaluationComponent } from './appreciation-human/appreciation-human-evaluation/appreciation-human-evaluation.component';

// ✅ Human Encouraging feature (جائزة الجامعة التشجيعية — القطاع الإنساني والتربوي والتجاري)
import { HumanEncouragingApplicationFormComponent } from './encouraging-human/encouraging-human-application-form/encouraging-human-application-form.component';
import { HumanEncouragingApplicationDetailsComponent } from './encouraging-human/encouraging-human-application-details/encouraging-human-application-details.component';
import { HumanEncouragingListComponent } from './encouraging-human/encouraging-human-list/encouraging-human-list.component';
import { HumanEncouragingMyApplicationsComponent } from './encouraging-human/encouraging-human-my-applications/encouraging-human-my-applications.component';
import { HumanEncouragingJudgeApplicationsComponent } from './encouraging-human/encouraging-human-judge-applications/encouraging-human-judge-applications.component';
import { HumanEncouragingEvaluationComponent } from './encouraging-human/encouraging-human-evaluation/encouraging-human-evaluation.component';

// ✅ Appreciation feature (جائزة الجامعة التقديرية — قطاع العلوم)
import { AppreciationListComponent } from './appreciation/appreciation-list/appreciation-list.component';
import { AppreciationMyApplicationsComponent } from './appreciation/appreciation-my-applications/appreciation-my-applications.component';
import { AppreciationJudgeApplicationsComponent } from './appreciation/appreciation-judge-applications/appreciation-judge-applications.component';
import { AppreciationApplicationDetailsComponent } from './appreciation/appreciation-application-details/appreciation-application-details.component';
import { AppreciationApplicationFormComponent } from './appreciation/appreciation-application-form/appreciation-application-form.component';
import { AppreciationEvaluationComponent } from './appreciation/appreciation-evaluation/appreciation-evaluation.component';

// ✅ Encouraging feature (جائزة الجامعة التشجيعية — قطاع العلوم)
import { EncouragingListComponent } from './encouraging/encouraging-list/encouraging-list.component';
import { EncouragingMyApplicationsComponent } from './encouraging/encouraging-my-applications/encouraging-my-applications.component';
import { EncouragingJudgeApplicationsComponent } from './encouraging/encouraging-judge-applications/encouraging-judge-applications.component';
import { EncouragingApplicationDetailsComponent } from './encouraging/encouraging-application-details/encouraging-application-details.component';
import { EncouragingApplicationFormComponent } from './encouraging/encouraging-application-form/encouraging-application-form.component';
import { EncouragingEvaluationComponent } from './encouraging/encouraging-evaluation/encouraging-evaluation.component';

// Admin
import { AdminDashboardComponent } from './Admin/admin-dashboard.component';
import { PrizesManagementComponent } from './management/prizes-management/prizes-management.component';
import { CategoriesManagementComponent } from './management/categories-management/categories-management.component';
import { CollegeDepartmentManagementComponent } from './management/college-department-management/college-department-management.component';
import { ReportsComponent } from './shared/reports/reports.component';
import { AwardsManagementComponent } from './management/awards-management/awards-management.component';
import { ApplicationListComponent } from './scientific-publishing/application-list/application-list.component';

// Supervisor
import { SupervisorDashboardComponent } from './supervisor/supervisor-dashboard.component';
import { UsersManagementComponent } from './management/users-management/users-management.component';

// Exceptions (admin + supervisor — نفس المكونات، المسار يحدد البادئة)
import { ExceptionsLandingComponent } from './exceptions/exceptions-landing/exceptions-landing.component';
import { EligibilityComponent } from './exceptions/eligibility/eligibility.component';
import { ExceptionEvaluationsComponent } from './exceptions/exception-evaluations/exception-evaluations.component';
import { ExceptionEvaluationDetailComponent } from './exceptions/exception-evaluation-detail/exception-evaluation-detail.component';
import { ExceptionNotesComponent } from './exceptions/exception-notes/exception-notes.component';
import { ExceptionApplicationsComponent } from './exceptions/exception-applications/exception-applications.component';
import { ExceptionApplicationHistoryComponent } from './exceptions/exception-application-history/exception-application-history.component';

// Judge
import { JudgeDashboardComponent } from './judge/judge-dashboard/judge-dashboard.component';

// Shared pages
import { NotFoundComponent } from './shared/not-found/not-found.component';
import { ForbiddenComponent } from './shared/forbidden/forbidden.component';
import { GrievanceListComponent } from './scientific-publishing/grievance-list/grievance-list.component';

// Guards
import { AuthGuard } from './core/guards/auth.guard';
import { RoleGuard } from './core/guards/role.guard';
import { awardOpenGuard } from './core/guards/award-open.guard';
import { GuestGuard } from './core/guards/guest-guard.guard';

/** الـ4 أنواع بيستخدموا نفس الـcomponent وبيتفرّقوا بالـroute data (admin + supervisor) */
const AWARD_ROUTES: Routes = [
  { path: '', redirectTo: 'scientific-publishing', pathMatch: 'full' },
  {
    path: 'scientific-publishing',
    component: AwardsManagementComponent,
    data: {
      prizeType: 'scientific-publishing',
      prizeTitle: 'جائزة مساهمة تكليف النشر العلمى',
    },
  },
  {
    path: 'appreciation',
    component: AwardsManagementComponent,
    data: { prizeType: 'appreciation', prizeTitle: 'جائزة الجامعة التقديرية' },
  },
  {
    path: 'encouraging',
    component: AwardsManagementComponent,
    data: { prizeType: 'encouraging', prizeTitle: 'جائزة الجامعة التشجيعية' },
  },
  {
    path: 'superiority',
    component: AwardsManagementComponent,
    data: { prizeType: 'superiority', prizeTitle: 'جائزة الجامعة للتفوق' },
  },
];

/** تعديلات استثنائية — مشتركة بين admin وsupervisor بحقوق متطابقة */
const EXCEPTION_ROUTES: Routes = [
  { path: '', component: ExceptionsLandingComponent },
  { path: 'eligibility', component: EligibilityComponent, title: 'تقييد التقديم' },
  { path: 'evaluations', component: ExceptionEvaluationsComponent },
  { path: 'evaluations/:id', component: ExceptionEvaluationDetailComponent },
  { path: 'notes', component: ExceptionNotesComponent },
  { path: 'applications', component: ExceptionApplicationsComponent },
  { path: 'applications/:id', component: ExceptionApplicationHistoryComponent },
];

const routes: Routes = [
  // ==================== Public (Guest only) ====================
  { path: 'sign-in', component: SignInComponent, canActivate: [GuestGuard] },
  { path: 'sign-up', component: SignUpComponent, canActivate: [GuestGuard] },
  {
    path: 'forgot-password',
    component: ForgotPasswordComponent,
    canActivate: [GuestGuard],
  },
  { path: 'select-prize', component: SelectPrizeComponent },

  // ==================== Applicant ====================
  {
    path: 'applicant',
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: ['applicant'] },
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: ApplicantDashboardComponent },

      {
        path: 'my-applications',
        component: PrizeMyApplicationsComponent,
        data: { roleArea: 'applicant' },
      },
      { path: 'grievances', component: GrievanceListComponent },
      {
        path: 'award-details',
        component: PrizeAwardDetailsComponent,
        data: { roleArea: 'applicant' },
      },

      {
        path: 'reports',
        component: ReportsComponent,
        data: { roleArea: 'applicant' },
      },

      {
        path: 'scientific-publishing',
        children: [
          {
            path: '',
            component: PrizeScientificPublishingComponent,
            data: { roleArea: 'applicant' },
          },
          {
            path: 'new',
            component: PrizeScientificPublishingComponent,
            data: { roleArea: 'applicant' },
            canActivate: [awardOpenGuard],
          },
          // ✅ صفحة التفاصيل (قراءة فقط عند إغلاق الجائزة/التقديم)
          {
            path: ':id/details',
            component: PrizeApplicationDetailsComponent,
            data: { roleArea: 'applicant' },
          },
          {
            path: ':id',
            component: PrizeScientificPublishingComponent,
            data: { roleArea: 'applicant' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard, awardOpenGuard],
            component: PrizeScientificPublishingComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
        ],
      },

      // ==================== Superiority (Applicant) — New standalone route ====================
      {
        path: 'superiority',
        children: [
          {
            path: 'new',
            component: SuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
            canActivate: [awardOpenGuard],
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard, awardOpenGuard],
            component: SuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
        ],
      },

      {
        path: 'superiority-applications',
        children: [
          {
            path: '',
            component: SuperiorityMyApplicationsComponent,
            data: { roleArea: 'applicant' },
          },
          {
            path: 'new',
            component: SuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
            canActivate: [awardOpenGuard],
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard, awardOpenGuard],
            component: SuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
          {
            path: ':id',
            component: SuperiorityApplicationDetailsComponent,
            data: { roleArea: 'applicant' },
          },
        ],
      },

      // ==================== Superiority Human (Applicant) ====================
      {
        path: 'superiority-human',
        children: [
          {
            path: 'new',
            component: HumanSuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
            canActivate: [awardOpenGuard],
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard, awardOpenGuard],
            component: HumanSuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
        ],
      },

      {
        path: 'superiority-human-applications',
        children: [
          {
            path: '',
            component: HumanSuperiorityMyApplicationsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
          {
            path: 'new',
            component: HumanSuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
            canActivate: [awardOpenGuard],
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard, awardOpenGuard],
            component: HumanSuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
          {
            path: ':id',
            component: HumanSuperiorityApplicationDetailsComponent,
            data: { roleArea: 'applicant' },
          },
        ],
      },

      // ==================== Human Appreciation (Applicant) ====================
      {
        path: 'appreciation-human',
        children: [
          {
            path: 'new',
            component: HumanAppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
            canActivate: [awardOpenGuard],
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard, awardOpenGuard],
            component: HumanAppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
        ],
      },

      {
        path: 'appreciation-human-applications',
        children: [
          {
            path: '',
            component: HumanAppreciationMyApplicationsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
          {
            path: 'new',
            component: HumanAppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
            canActivate: [awardOpenGuard],
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard, awardOpenGuard],
            component: HumanAppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
          {
            path: ':id',
            component: HumanAppreciationApplicationDetailsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
        ],
      },

      // ==================== Human Encouraging (Applicant) ====================
      {
        path: 'encouraging-human',
        children: [
          {
            path: 'new',
            component: HumanEncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
            canActivate: [awardOpenGuard],
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard, awardOpenGuard],
            component: HumanEncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
        ],
      },

      {
        path: 'encouraging-human-applications',
        children: [
          {
            path: '',
            component: HumanEncouragingMyApplicationsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
          {
            path: 'new',
            component: HumanEncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
            canActivate: [awardOpenGuard],
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard, awardOpenGuard],
            component: HumanEncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
          {
            path: ':id',
            component: HumanEncouragingApplicationDetailsComponent,
            data: { roleArea: 'applicant' },
          },
        ],
      },

      // ==================== Appreciation (Applicant) ====================
      {
        path: 'appreciation',
        children: [
          {
            path: 'new',
            component: AppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
            canActivate: [awardOpenGuard],
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard, awardOpenGuard],
            component: AppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
        ],
      },

      {
        path: 'appreciation-applications',
        children: [
          {
            path: '',
            component: AppreciationMyApplicationsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
          {
            path: 'new',
            component: AppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
            canActivate: [awardOpenGuard],
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard, awardOpenGuard],
            component: AppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
          {
            path: ':id',
            component: AppreciationApplicationDetailsComponent,
            data: { roleArea: 'applicant' },
          },
        ],
      },

      // ==================== Encouraging (Applicant) ====================
      {
        path: 'encouraging',
        children: [
          {
            path: 'new',
            component: EncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
            canActivate: [awardOpenGuard],
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard, awardOpenGuard],
            component: EncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
        ],
      },

      {
        path: 'encouraging-applications',
        children: [
          {
            path: '',
            component: EncouragingMyApplicationsComponent,
            data: { roleArea: 'applicant' },
          },
          {
            path: 'new',
            component: EncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
            canActivate: [awardOpenGuard],
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard, awardOpenGuard],
            component: EncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'applicant' },
          },
          {
            path: ':id',
            component: EncouragingApplicationDetailsComponent,
            data: { roleArea: 'applicant' },
          },
        ],
      },

      { path: 'select-award', component: SelectAwardComponent },
      { path: 'select-prize', component: SelectPrizeComponent },
      { path: 'select-sector', component: SelectSectorComponent },

      { path: 'profile', component: ProfilesComponent },
    ],
  },

  // ==================== Admin ====================
  {
    path: 'admin',
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: ['admin'] },
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: AdminDashboardComponent },
      {
        path: 'users',
        component: UsersManagementComponent,
        data: { roleArea: 'admin' },
      },
      { path: 'prizes', component: PrizesManagementComponent },
      { path: 'categories', component: CategoriesManagementComponent },
      {
        path: 'college-department',
        component: CollegeDepartmentManagementComponent,
      },
      { path: 'profile', component: ProfilesComponent },
      {
        path: 'reports',
        component: ReportsComponent,
        data: { roleArea: 'admin' },
      },
      { path: 'grievances', component: GrievanceListComponent },

      { path: 'exceptions', children: EXCEPTION_ROUTES },

      { path: 'select-sector', component: SelectSectorComponent },
      { path: 'select-award', component: SelectAwardComponent },
      // تفاصيل الجائزة (قراءة فقط للإدارة) — وجهة إشعار فتح جائزة جديدة
      {
        path: 'award-details',
        component: PrizeAwardDetailsComponent,
        data: { roleArea: 'admin' },
      },

      { path: 'awards', children: AWARD_ROUTES },

      {
        path: 'applications',
        children: [
          {
            path: '',
            component: ApplicationListComponent,
            data: { roleArea: 'admin' },
          },
          {
            path: ':id',
            component: PrizeApplicationDetailsComponent,
            data: { roleArea: 'admin' },
          },
        ],
      },

      // ==================== Superiority (Admin) ====================
      {
        path: 'superiority-applications',
        children: [
          {
            path: '',
            component: SuperiorityListComponent,
            data: { roleArea: 'admin' },
          },
          {
            path: ':id',
            component: SuperiorityApplicationDetailsComponent,
            data: { roleArea: 'admin' },
          },
        ],
      },

      // ==================== Superiority Human (Admin) ====================
      {
        path: 'superiority-human-applications',
        children: [
          {
            path: '',
            component: HumanSuperiorityListComponent,
            data: { roleArea: 'admin' },
          },
          {
            path: ':id',
            component: HumanSuperiorityApplicationDetailsComponent,
            data: { roleArea: 'admin' },
          },
        ],
      },

      // ==================== Human Appreciation (Admin) ====================
      {
        path: 'appreciation-human-applications',
        children: [
          {
            path: '',
            component: HumanAppreciationListComponent,
            data: { roleArea: 'admin' },
          },
          {
            path: ':id',
            component: HumanAppreciationApplicationDetailsComponent,
            data: { roleArea: 'admin' },
          },
        ],
      },

      // ==================== Human Encouraging (Admin) ====================
      {
        path: 'encouraging-human-applications',
        children: [
          {
            path: '',
            component: HumanEncouragingListComponent,
            data: { roleArea: 'admin' },
          },
          {
            path: ':id',
            component: HumanEncouragingApplicationDetailsComponent,
            data: { roleArea: 'admin' },
          },
        ],
      },

      // ==================== Appreciation (Admin) ====================
      {
        path: 'appreciation-applications',
        children: [
          {
            path: '',
            component: AppreciationListComponent,
            data: { roleArea: 'admin' },
          },
          {
            path: ':id',
            component: AppreciationApplicationDetailsComponent,
            data: { roleArea: 'admin' },
          },
        ],
      },

      // ==================== Encouraging (Admin) ====================
      {
        path: 'encouraging-applications',
        children: [
          {
            path: '',
            component: EncouragingListComponent,
            data: { roleArea: 'admin' },
          },
          {
            path: ':id',
            component: EncouragingApplicationDetailsComponent,
            data: { roleArea: 'admin' },
          },
        ],
      },
    ],
  },

  // ==================== Supervisor ====================
  {
    path: 'supervisor',
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: ['supervisor'] },
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: SupervisorDashboardComponent },
      { path: 'profile', component: ProfilesComponent },
      {
        path: 'users',
        component: UsersManagementComponent,
        data: { roleArea: 'supervisor' },
      },
      {
        path: 'reports',
        component: ReportsComponent,
        data: { roleArea: 'supervisor' },
      },

      { path: 'prizes', component: PrizesManagementComponent },
      { path: 'categories', component: CategoriesManagementComponent },
      {
        path: 'college-department',
        component: CollegeDepartmentManagementComponent,
      },

      { path: 'exceptions', children: EXCEPTION_ROUTES },

      { path: 'select-sector', component: SelectSectorComponent },
      { path: 'select-award', component: SelectAwardComponent },
      // تفاصيل الجائزة (قراءة فقط لرئيس اللجنة) — وجهة إشعار فتح جائزة جديدة
      {
        path: 'award-details',
        component: PrizeAwardDetailsComponent,
        data: { roleArea: 'supervisor' },
      },

      { path: 'awards', children: AWARD_ROUTES },

      {
        path: 'applications',
        children: [
          {
            path: '',
            component: ApplicationListComponent,
            data: { roleArea: 'supervisor' },
          },
          {
            path: ':id',
            component: PrizeApplicationDetailsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
        ],
      },

      // ==================== Superiority (Supervisor) ====================
      {
        path: 'superiority-applications',
        children: [
          {
            path: '',
            component: SuperiorityListComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: SuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
          {
            path: ':id',
            component: SuperiorityApplicationDetailsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
        ],
      },

      // ==================== Superiority Human (Supervisor) ====================
      {
        path: 'superiority-human-applications',
        children: [
          {
            path: '',
            component: HumanSuperiorityListComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: HumanSuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
          {
            path: ':id',
            component: HumanSuperiorityApplicationDetailsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
        ],
      },

      // ==================== Human Appreciation (Supervisor) ====================
      {
        path: 'appreciation-human-applications',
        children: [
          {
            path: '',
            component: HumanAppreciationListComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: HumanAppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
          {
            path: ':id',
            component: HumanAppreciationApplicationDetailsComponent,
            data: { roleArea: 'supervisor' },
          },
        ],
      },

      // ==================== Human Encouraging (Supervisor) ====================
      {
        path: 'encouraging-human-applications',
        children: [
          {
            path: '',
            component: HumanEncouragingListComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: HumanEncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
          {
            path: ':id',
            component: HumanEncouragingApplicationDetailsComponent,
            data: { roleArea: 'supervisor' },
          },
        ],
      },

      // ==================== Appreciation (Supervisor) ====================
      {
        path: 'appreciation-applications',
        children: [
          {
            path: '',
            component: AppreciationListComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: AppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
          {
            path: ':id',
            component: AppreciationApplicationDetailsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
        ],
      },

      // ==================== Encouraging (Supervisor) ====================
      {
        path: 'encouraging-applications',
        children: [
          {
            path: '',
            component: EncouragingListComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: EncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'supervisor' },
          },
          {
            path: ':id',
            component: EncouragingApplicationDetailsComponent,
            data: { roleArea: 'supervisor' },
          },
        ],
      },

      { path: 'grievances', component: GrievanceListComponent },
    ],
  },

  // ==================== Judge ====================
  {
    path: 'judge',
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: ['judge'] },
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: JudgeDashboardComponent },
      { path: 'profile', component: ProfilesComponent },

      {
        path: 'reports',
        component: ReportsComponent,
        data: { roleArea: 'judge' },
      },
      // نفس تصميم صفحة تقارير المحكّم (ReportsComponent) لكن بتقارير المحكّم الشخصية فقط
      {
        path: 'my-reports',
        component: ReportsComponent,
        data: { roleArea: 'judge', myReports: true },
      },

      {
        // ⚠️ كان `ApplicationListComponent` (نشر علمي بالكامل).
        // يتوزّع المكوّن الآن حسب الجائزة المختارة: التفوق → Superiority API،
        // وإلا → نفس سلوك النشر العلمي القديم (من دون تغيير).
        path: 'assigned-applications',
        component: AssignedApplicationsComponent,
        data: { roleArea: 'judge' },
      },

      // ✅ الطلبات المسندة للمحكّم — نظام النشر العلمي
      {
        path: 'scientific-judge-applications',
        component: ScientificJudgeApplicationsComponent,
        data: { roleArea: 'judge' },
      },

      // ✅ الطلبات المسندة للمحكّم — جائزة التفوق (القطاع العلمي)
      {
        path: 'superiority-judge-applications',
        component: SuperiorityJudgeApplicationsComponent,
        data: { roleArea: 'judge' },
      },

      // ✅ الطلبات المسندة للمحكّم — جائزة التفوق (القطاع الإنساني)
      {
        path: 'superiority-human-judge-applications',
        component: HumanSuperiorityJudgeApplicationsComponent,
        data: { roleArea: 'judge' },
      },

      // ✅ الطلبات المسندة للمحكّم — جائزة الجامعة التقديرية (القطاع الإنساني)
      {
        path: 'appreciation-human-judge-applications',
        component: HumanAppreciationJudgeApplicationsComponent,
        data: { roleArea: 'judge' },
      },

      // ✅ الطلبات المسندة للمحكّم — جائزة الجامعة التشجيعية (القطاع الإنساني)
      {
        path: 'encouraging-human-judge-applications',
        component: HumanEncouragingJudgeApplicationsComponent,
        data: { roleArea: 'judge' },
      },

      // تفاصيل الطلب في وضع التحكيم (نفس component الإدارة مع Reviewer Mode)
      {
        path: 'applications',
        children: [
          {
            path: ':id',
            component: PrizeApplicationDetailsComponent,
            data: { roleArea: 'judge' },
          },
        ],
      },

      {
        path: 'grievances',
        component: GrievanceListComponent,
        data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  scope: 'assigned' },
      },
      {
        path: 'my-grievances',
        component: GrievanceListComponent,
        data: { scope: 'mine' },
      },

      { path: 'select-prize', component: SelectPrizeComponent },
      { path: 'select-sector', component: SelectSectorComponent },
      { path: 'select-award', component: SelectAwardComponent },

      {
        path: 'my-applications',
        component: PrizeMyApplicationsComponent,
        data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
      },
      {
        path: 'award-details',
        component: PrizeAwardDetailsComponent,
        data: { roleArea: 'judge' },
      },

      {
        path: 'scientific-publishing',
        children: [
          {
            path: '',
            component: PrizeScientificPublishingComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: 'new',
            component: PrizeScientificPublishingComponent,
            data: { roleArea: 'judge' },
          },
          {
            path: ':id/details',
            component: PrizeApplicationDetailsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id',
            component: PrizeScientificPublishingComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: PrizeScientificPublishingComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
        ],
      },

      // ==================== Superiority (Judge) ====================
      {
        path: 'superiority-applications',
        children: [
          // ✅ طلبات التفوق التي قدّمها المحكّم بعينه (القطاعين) مع فلتر القطاع
          {
            path: '',
            component: SuperiorityMyApplicationsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: SuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id',
            component: SuperiorityApplicationDetailsComponent,
            data: { roleArea: 'judge' },
          },
          {
            path: ':id/evaluate',
            component: SuperiorityEvaluationComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
        ],
      },

      {
        path: 'superiority',
        children: [
          {
            path: 'new',
            component: SuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: SuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
        ],
      },

      // ==================== Superiority Human (Judge) ====================
      {
        path: 'superiority-human-applications',
        children: [
          // ✅ الطلبات التي قدّمها المحكّم بعينه
          {
            path: '',
            component: HumanSuperiorityMyApplicationsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: HumanSuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id',
            component: HumanSuperiorityApplicationDetailsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          // ⚠️ يُعرَّف بعد `:id` كي لا يبتلع هذا المسار مسار `evaluate`
          {
            path: ':id/evaluate',
            component: HumanSuperiorityEvaluationComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
        ],
      },

      {
        path: 'superiority-human',
        children: [
          {
            path: 'new',
            component: HumanSuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: HumanSuperiorityApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
        ],
      },

      // ==================== Human Appreciation (Judge) ====================
      {
        path: 'appreciation-human-applications',
        children: [
          // ✅ الطلبات التي قدّمها المحكّم بعينه
          {
            path: '',
            component: HumanAppreciationMyApplicationsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: HumanAppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id',
            component: HumanAppreciationApplicationDetailsComponent,
            data: { roleArea: 'judge' },
          },
          // ⚠️ يُعرَّف بعد `:id` كي لا يبتلع هذا المسار مسار `evaluate`
          {
            path: ':id/evaluate',
            component: HumanAppreciationEvaluationComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
        ],
      },

      {
        path: 'appreciation-human',
        children: [
          {
            path: 'new',
            component: HumanAppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: HumanAppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
        ],
      },

      // ==================== Human Encouraging (Judge) ====================
      {
        path: 'encouraging-human-applications',
        children: [
          // ✅ الطلبات التي قدّمها المحكّم بعينه
          {
            path: '',
            component: HumanEncouragingMyApplicationsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: HumanEncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id',
            component: HumanEncouragingApplicationDetailsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          // ⚠️ يُعرَّف بعد `:id` كي لا يبتلع هذا المسار مسار `evaluate`
          {
            path: ':id/evaluate',
            component: HumanEncouragingEvaluationComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
        ],
      },

      {
        path: 'encouraging-human',
        children: [
          {
            path: 'new',
            component: HumanEncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: HumanEncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
        ],
      },

      // ==================== Appreciation (Judge) ====================
      {
        path: 'appreciation-applications',
        children: [
          {
            path: '',
            component: AppreciationMyApplicationsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: AppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id',
            component: AppreciationApplicationDetailsComponent,
            data: { roleArea: 'judge' },
          },
          {
            path: ':id/evaluate',
            component: AppreciationEvaluationComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
        ],
      },

      {
        path: 'appreciation',
        children: [
          {
            path: 'new',
            component: AppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: AppreciationApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
        ],
      },

      // ✅ الطلبات المسندة للمحكّم — جائزة الجامعة التقديرية
      {
        path: 'appreciation-judge-applications',
        component: AppreciationJudgeApplicationsComponent,
        data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
      },

      // ==================== Encouraging (Judge) ====================
      {
        path: 'encouraging-applications',
        children: [
          {
            path: '',
            component: EncouragingMyApplicationsComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: EncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id',
            component: EncouragingApplicationDetailsComponent,
            data: { roleArea: 'judge' },
          },
          {
            path: ':id/evaluate',
            component: EncouragingEvaluationComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
        ],
      },

      {
        path: 'encouraging',
        children: [
          {
            path: 'new',
            component: EncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
          {
            path: ':id/edit',
            canActivate: [RoleGuard],
            component: EncouragingApplicationFormComponent,
            data: { roles: ['applicant', 'judge', 'supervisor'], adminEditRedirect: true,  roleArea: 'judge' },
          },
        ],
      },

      // ✅ الطلبات المسندة للمحكّم — جائزة الجامعة التشجيعية
      {
        path: 'encouraging-judge-applications',
        component: EncouragingJudgeApplicationsComponent,
        data: { roleArea: 'judge' },
      },
    ],
  },

  // ==================== In-App Notifications (كل الأدوار) ====================
  {
    path: 'notifications',
    component: NotificationsComponent,
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: ['applicant', 'judge', 'supervisor', 'admin'] },
  },

  // ==================== Error pages ====================
  {
    path: 'forbidden',
    component: ForbiddenComponent,
    canActivate: [AuthGuard],
  },

  // الصفحة التعريفية العامة (Landing Page) — زر «تسجيل الدخول» يوجّه إلى /sign-in
  { path: '', component: LandingComponent, pathMatch: 'full' },

  // فريق العمل — عام بدون أي حارس أو صلاحية (متاح للمسجّل وغير المسجّل)
  { path: 'team', component: TeamComponent },

  // مركز المساعدة — عام بدون أي حارس أو صلاحية (متاح للمسجّل وغير المسجّل)
  { path: 'help', component: HelpComponent },

  // 404
  { path: '**', component: NotFoundComponent },
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, {
      scrollPositionRestoration: 'top',
    }),
  ],
  exports: [RouterModule],
})
export class AppRoutingModule {}
