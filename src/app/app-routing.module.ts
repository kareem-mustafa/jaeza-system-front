import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

// Auth
import { SignInComponent } from './auth/sign-in/sign-in.component';
import { SignUpComponent } from './auth/sign-up/sign-up.component';
import { ForgotPasswordComponent } from './auth/forgot-password/forgot-password.component';

// Applicant
import { SelectAwardComponent } from './components/select-award/select-award.component';
import { SelectPrizeComponent } from './components/select-prize/select-prize.component';
import { SelectSectorComponent } from './components/select-sector/select-sector.component';
import { ApplicantDashboardComponent } from './applicant/applicant-dashboard.component';
import { ProfilesComponent } from './shared/profiles/profiles.component';
import { NotificationsComponent } from './shared/notifications/notifications.component';
import { AuthorsManagementComponent } from './management/authors-management/authors-management.component';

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

// Judge
import { JudgeDashboardComponent } from './judge/judge-dashboard/judge-dashboard.component';
import { JudgeReportsComponent } from './judge/judge-reports/judge-reports.component';

// Shared pages
import { NotFoundComponent } from './shared/not-found/not-found.component';
import { ForbiddenComponent } from './shared/forbidden/forbidden.component';
import { GrievanceListComponent } from './scientific-publishing/grievance-list/grievance-list.component';

// Guards
import { AuthGuard } from './core/guards/auth.guard';
import { RoleGuard } from './core/guards/role.guard';
import { GuestGuard } from './core/guards/guest-guard.guard';

/** الـ4 أنواع بيستخدموا نفس الـcomponent وبيتفرّقوا بالـroute data (admin + supervisor) */
const AWARD_ROUTES: Routes = [
  { path: '', redirectTo: 'scientific-publishing', pathMatch: 'full' },
  {
    path: 'scientific-publishing',
    component: AwardsManagementComponent,
    data: { prizeType: 'scientific-publishing', prizeTitle: 'جائزة مساهمة تكليف النشر العلمى' },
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

const routes: Routes = [

  // ==================== Public (Guest only) ====================
  { path: 'sign-in', component: SignInComponent, canActivate: [GuestGuard] },
  { path: 'sign-up', component: SignUpComponent, canActivate: [GuestGuard] },
  { path: 'forgot-password', component: ForgotPasswordComponent, canActivate: [GuestGuard] },
  { path: 'select-prize', component: SelectPrizeComponent },

  // ==================== Applicant ====================
  {
    path: 'applicant',
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: ['applicant'] },
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: ApplicantDashboardComponent },

      { path: 'my-applications', component: PrizeMyApplicationsComponent, data: { roleArea: 'applicant' } },
      { path: 'grievances', component: GrievanceListComponent },
      { path: 'award-details', component: PrizeAwardDetailsComponent, data: { roleArea: 'applicant' } },

      { path: 'reports', component: ReportsComponent, data: { roleArea: 'applicant' } },
      { path: 'authors', component: AuthorsManagementComponent },

      {
        path: 'scientific-publishing',
        children: [
          { path: '', component: PrizeScientificPublishingComponent, data: { roleArea: 'applicant' } },
          { path: 'new', component: PrizeScientificPublishingComponent, data: { roleArea: 'applicant' } },
          { path: ':id', component: PrizeScientificPublishingComponent, data: { roleArea: 'applicant' } },
          { path: ':id/edit', component: PrizeScientificPublishingComponent, data: { roleArea: 'applicant' } },
        ],
      },

      // ==================== Superiority (Applicant) — New standalone route ====================
      {
        path: 'superiority',
        children: [
          { path: 'new', component: SuperiorityApplicationFormComponent, data: { roleArea: 'applicant' } },
          { path: ':id/edit', component: SuperiorityApplicationFormComponent, data: { roleArea: 'applicant' } },
        ],
      },

      {
        path: 'superiority-applications',
        children: [
          { path: '', component: SuperiorityMyApplicationsComponent, data: { roleArea: 'applicant' } },
          { path: 'new', component: SuperiorityApplicationFormComponent, data: { roleArea: 'applicant' } },
          { path: ':id/edit', component: SuperiorityApplicationFormComponent, data: { roleArea: 'applicant' } },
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
      { path: 'users', component: UsersManagementComponent, data: { roleArea: 'admin' } },
      { path: 'prizes', component: PrizesManagementComponent },
      { path: 'categories', component: CategoriesManagementComponent },
      { path: 'college-department', component: CollegeDepartmentManagementComponent },
      { path: 'profile', component: ProfilesComponent },
      { path: 'reports', component: ReportsComponent, data: { roleArea: 'admin' } },

      { path: 'select-sector', component: SelectSectorComponent },
      { path: 'select-award', component: SelectAwardComponent },

      { path: 'awards', children: AWARD_ROUTES },

      {
        path: 'applications',
        children: [
          { path: '', component: ApplicationListComponent, data: { roleArea: 'admin' } },
          { path: ':id', component: PrizeApplicationDetailsComponent, data: { roleArea: 'admin' } },
        ],
      },

      // ==================== Superiority (Admin) ====================
      {
        path: 'superiority-applications',
        children: [
          { path: '', component: SuperiorityListComponent, data: { roleArea: 'admin' } },
          { path: ':id/edit', component: SuperiorityApplicationFormComponent, data: { roleArea: 'admin' } },
          { path: ':id', component: SuperiorityApplicationDetailsComponent, data: { roleArea: 'admin' } },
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
      { path: 'users', component: UsersManagementComponent, data: { roleArea: 'supervisor' } },
      { path: 'reports', component: ReportsComponent, data: { roleArea: 'supervisor' } },

      { path: 'prizes', component: PrizesManagementComponent },
      { path: 'categories', component: CategoriesManagementComponent },
      { path: 'college-department', component: CollegeDepartmentManagementComponent },

      { path: 'select-sector', component: SelectSectorComponent },
      { path: 'select-award', component: SelectAwardComponent },

      { path: 'awards', children: AWARD_ROUTES },

      {
        path: 'applications',
        children: [
          { path: '', component: ApplicationListComponent, data: { roleArea: 'supervisor' } },
          { path: ':id', component: PrizeApplicationDetailsComponent, data: { roleArea: 'supervisor' } },
        ],
      },

      // ==================== Superiority (Supervisor) ====================
      {
        path: 'superiority-applications',
        children: [
          { path: '', component: SuperiorityListComponent, data: { roleArea: 'supervisor' } },
          { path: ':id/edit', component: SuperiorityApplicationFormComponent, data: { roleArea: 'supervisor' } },
          { path: ':id', component: SuperiorityApplicationDetailsComponent, data: { roleArea: 'supervisor' } },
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

      { path: 'reports', component: ReportsComponent, data: { roleArea: 'judge' } },
      { path: 'my-reports', component: JudgeReportsComponent },
      { path: 'authors', component: AuthorsManagementComponent },

      {
        // ⚠️ كان `ApplicationListComponent` (نشر علمي 100%).
        // دلوقتي component بيوزّع حسب الجائزة المختارة: تفوق → Superiority API،
        // وإلا → نفس سلوك النشر العلمي القديم (من غير تغيير).
        // ✅ رابط بديل لكل نظام بجائزة مستقلة (دي اللي الـsidebar بيستخدمها):
        //    - /judge/scientific-judge-applications  → النشر العلمي
        //    - /judge/superiority-judge-applications → التفوق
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

      // ✅ الطلبات المسندة للمحكّم — جائزة التفوق
      {
        path: 'superiority-judge-applications',
        component: SuperiorityJudgeApplicationsComponent,
        data: { roleArea: 'judge' },
      },

      // تفاصيل الطلب في وضع التحكيم (نفس component الإدارة مع Reviewer Mode)
      {
        path: 'applications',
        children: [
          { path: ':id', component: PrizeApplicationDetailsComponent, data: { roleArea: 'judge' } },
        ],
      },

      { path: 'grievances', component: GrievanceListComponent, data: { scope: 'assigned' } },
      { path: 'my-grievances', component: GrievanceListComponent, data: { scope: 'mine' } },

      { path: 'select-prize', component: SelectPrizeComponent },
      { path: 'select-sector', component: SelectSectorComponent },
      { path: 'select-award', component: SelectAwardComponent },

      { path: 'my-applications', component: PrizeMyApplicationsComponent, data: { roleArea: 'judge' } },
      { path: 'award-details', component: PrizeAwardDetailsComponent, data: { roleArea: 'judge' } },

      {
        path: 'scientific-publishing',
        children: [
          { path: '', component: PrizeScientificPublishingComponent, data: { roleArea: 'judge' } },
          { path: 'new', component: PrizeScientificPublishingComponent, data: { roleArea: 'judge' } },
          { path: ':id/edit', component: PrizeScientificPublishingComponent, data: { roleArea: 'judge' } },
        ],
      },

      
      // ==================== Superiority (Judge) ====================
      {
        path: 'superiority-applications',
        children: [
          // ✅ الطلبات اللي قدّمها المحكّم **نفسه** (مش المسندة إليه).
          //    الطلبات المسندة للمحكّم لتقييمها موجودة في
          //    `/judge/superiority-judge-applications`.
          { path: '', component: SuperiorityMyApplicationsComponent, data: { roleArea: 'judge' } },
          { path: ':id/edit', component: SuperiorityApplicationFormComponent, data: { roleArea: 'judge' } },
          { path: ':id', component: SuperiorityApplicationDetailsComponent, data: { roleArea: 'judge' } },
          // ⚠️ تقييم المحكّم — `allowRoles("judge")` في الباك
          //    (GET|POST|PUT /:id/evaluations…)، فالصفحة Judge فقط.
          //    ⚠️ لازم **بعد** `:id` وإلا الـ`:id` كان هيبلع الـ`evaluate`.
          { path: ':id/evaluate', component: SuperiorityEvaluationComponent, data: { roleArea: 'judge' } },
        ],
      },

      // ✅ تقديم طلب تفوق كمحكّم — `allowRoles("applicant", "judge")` على
      //    `POST /superiority/general/applications` في الباك، و
      //    `startNewApplication()` في award-details بينادي `/${roleArea}/superiority/new`.
      {
        path: 'superiority',
        children: [
          { path: 'new', component: SuperiorityApplicationFormComponent, data: { roleArea: 'judge' } },
          { path: ':id/edit', component: SuperiorityApplicationFormComponent, data: { roleArea: 'judge' } },
        ],
      },
    ],
  },

  // ==================== In-App Notifications (كل الأدوار) ====================
  // ⚠️ متضافش المسار ده لـ AppComponent.blankRoutes، وإلا الـsidebar والـnavbar (والـbell) هيختفوا.
  {
    path: 'notifications',
    component: NotificationsComponent,
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: ['applicant', 'judge', 'supervisor', 'admin'] },
  },

  // ==================== Error pages ====================
  // 403: RoleGuard بيحوّل لها لما الدور غير مسموح
  { path: 'forbidden', component: ForbiddenComponent, canActivate: [AuthGuard] },

  { path: '', redirectTo: '/sign-in', pathMatch: 'full' },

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
