import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

// Auth components
import { SignInComponent } from './auth/sign-in/sign-in.component';
import { SignUpComponent } from './auth/sign-up/sign-up.component';
import { ForgotPasswordComponent } from './auth/forgot-password/forgot-password.component';

// Applicant
import { SelectAwardComponent } from './applicant/Scientific-Publication/select-award-1/select-award.component';
import { SelectPrizeComponent } from './components/select-prize/select-prize.component';
import { SelectSectorComponent } from './applicant/global/select-sector/select-sector.component';
import { ApplicantDashboardComponent } from './applicant/global/applicant-dashboard/applicant-dashboard.component';
import { ApplicantProfileComponent } from './applicant/global/applicant-profile/applicant-profile.component';
import { AwardDetailsComponent } from './applicant/Scientific-Publication/award-details-1/award-details.component';
import { MyApplicationsComponent } from './applicant/Scientific-Publication/my-applications-1/my-applications.component';
import { NotificationsComponent } from './shared/notifications/notifications.component';
import { ScientificPublishingComponent } from './applicant/Scientific-Publication/scientific-publishing-1/scientific-publishing.component';
import { APReportsComponent } from './applicant/global/ap-reports/ap-reports.component';
import { AuthorsManagementComponent } from './shared/authors-management/authors-management.component';

// Admin - Global
import { SettingsComponent } from './Admin/global/settings/settings.component';
import { AdminDashboardComponent } from './Admin/global/admin-dashboard/admin-dashboard.component';
import { UsersManagementComponent } from './Admin/global/users-management/users-management.component';
import { PrizesManagementComponent } from './Admin/global/prizes-management/prizes-management.component';
import { CategoriesManagementComponent } from './Admin/global/categories-management/categories-management.component';
import { CollegeDepartmentManagementComponent } from './Admin/global/college-department-management/college-department-management.component';
import { AdminProfileComponent } from './Admin/global/admin-profile/admin-profile.component';
import { AdminReportsComponent } from './Admin/global/admin-reports/admin-reports.component';

// Admin - Awards (4 types)
import { AwardsManagementComponent }  from './Admin/Scientific-Publication/awards-management-1/awards-management.component';
import { AwardsManagement2Component } from './Admin/appreciation/awards-management-2/awards-management-2.component';
import { AwardsManagement3Component } from './Admin/encouraging/awards-management-3/awards-management-3.component';
import { AwardsManagement4Component } from './Admin/superiority/awards-management-4/awards-management-4.component';

// Admin - Applications
import { ApplicationsManagementComponent } from './Admin/Scientific-Publication/applications-management-1/applications-management.component';
import { ApplicationDetailsComponent } from './Admin/Scientific-Publication/application-details-1/application-details.component';

// Supervisor
import { SupervisorDashboardComponent } from './supervisor/global/supervisor-dashboard/supervisor-dashboard.component';
import { SupervisorProfileComponent } from './supervisor/global/supervisor-profile/supervisor-profile.component';
import { ApplicationsManagement1SVComponent } from './supervisor/Scientific-Publication/applications-management1-sv/applications-management1-sv.component';
import { ApplicationDetails1SVComponent } from './supervisor/Scientific-Publication/application-details1-sv/application-details1-sv.component';
import { SVUserManagementComponent } from './supervisor/global/sv-user-management/sv-user-management.component';
import { SVReportsComponent } from './supervisor/global/sv-reports/sv-reports.component';

// Judge
import { JudgeDashboardComponent } from './judge/global/judge-dashboard/judge-dashboard.component';
import { JudgeProfileComponent } from './judge/global/judge-profile/judge-profile.component';
import { AwardDetails1JudgeComponent } from './judge/Scientific-Publication/award-details1-judge/award-details1-judge.component';
import { MyApplications1JudgeComponent } from './judge/Scientific-Publication/my-applications1-judge/my-applications1-judge.component';
import { ScientificPublishing1JudgeComponent } from './judge/Scientific-Publication/scientific-publishing1-judge/scientific-publishing1-judge.component';
import { JudgeAssignedApplicationsComponentComponent } from './judge/Scientific-Publication/judge-assigned-applications-component/judge-assigned-applications-component.component';

// ✅ جديد: تقارير المحكّم
import { JuReportsComponent } from './judge/global/ju-reports/ju-reports.component';
import { MyReportsComponent } from './judge/global/my-reports/my-reports.component';

// ✅ صفحات الأخطاء (404 / 403)
import { NotFoundComponent } from './shared/not-found/not-found.component';
import { ForbiddenComponent } from './shared/forbidden/forbidden.component';

// صفحة التظلمات (مشتركة لكل الأدوار)
import { GrievanceListComponent } from './shared/grievance-list/grievance-list.component';

// Guards
import { AuthGuard } from './core/guards/auth.guard';
import { RoleGuard } from './core/guards/role.guard';
import { GuestGuard } from './core/guards/guest-guard.guard';

const routes: Routes = [

  // ==================== Public (Guest only) ====================
  {
    path: 'sign-in',
    component: SignInComponent,
    canActivate: [GuestGuard],
  },
  {
    path: 'sign-up',
    component: SignUpComponent,
    canActivate: [GuestGuard],
  },
  {
    path: 'forgot-password',
    component: ForgotPasswordComponent,
    canActivate: [GuestGuard],
  },
  {
    path: 'select-prize',
    component: SelectPrizeComponent,
  },

  // ==================== Applicant ====================
  {
    path: 'applicant',
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: ['applicant'] },
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: ApplicantDashboardComponent },

      { path: 'my-applications', component: MyApplicationsComponent },
      { path: 'grievances', component: GrievanceListComponent },
      { path: 'award-details', component: AwardDetailsComponent },

      { path: 'reports', component: APReportsComponent },
      { path: 'authors', component: AuthorsManagementComponent },

      {
        path: 'scientific-publishing',
        children: [
          { path: '', component: ScientificPublishingComponent },
          { path: 'new', component: ScientificPublishingComponent },
          { path: ':id/edit', component: ScientificPublishingComponent },
        ],
      },

      { path: 'select-award', component: SelectAwardComponent },
      { path: 'select-prize', component: SelectPrizeComponent },
      { path: 'select-sector', component: SelectSectorComponent },

      { path: 'profile', component: ApplicantProfileComponent },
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
      { path: 'users', component: UsersManagementComponent },
      { path: 'prizes', component: PrizesManagementComponent },
      { path: 'categories', component: CategoriesManagementComponent },
      { path: 'college-department', component: CollegeDepartmentManagementComponent },
      { path: 'profile', component: AdminProfileComponent },
      { path: 'settings', component: SettingsComponent },
      { path: 'reports', component: AdminReportsComponent },

      {
        path: 'awards',
        children: [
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
            component: AwardsManagement2Component,
            data: {
              prizeType: 'appreciation',
              prizeTitle: 'جائزة الجامعة التقديرية',
            },
          },
          {
            path: 'encouraging',
            component: AwardsManagement3Component,
            data: {
              prizeType: 'encouraging',
              prizeTitle: 'جائزة الجامعة التشجيعية',
            },
          },
          {
            path: 'superiority',
            component: AwardsManagement4Component,
            data: {
              prizeType: 'superiority',
              prizeTitle: 'جائزة الجامعة للتفوق',
            },
          },
        ],
      },

      {
        path: 'applications',
        children: [
          { path: '', component: ApplicationsManagementComponent },
          { path: ':id', component: ApplicationDetailsComponent },
        ],
      },

      { path: 'grievances', component: GrievanceListComponent },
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
      { path: 'profile', component: SupervisorProfileComponent },
      { path: 'users', component: SVUserManagementComponent },

      { path: 'reports', component: SVReportsComponent },

      { path: 'prizes', component: PrizesManagementComponent },
      { path: 'categories', component: CategoriesManagementComponent },
      { path: 'college-department', component: CollegeDepartmentManagementComponent },

      {
        path: 'awards',
        children: [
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
            component: AwardsManagement2Component,
            data: {
              prizeType: 'appreciation',
              prizeTitle: 'جائزة الجامعة التقديرية',
            },
          },
          {
            path: 'encouraging',
            component: AwardsManagement3Component,
            data: {
              prizeType: 'encouraging',
              prizeTitle: 'جائزة الجامعة التشجيعية',
            },
          },
          {
            path: 'superiority',
            component: AwardsManagement4Component,
            data: {
              prizeType: 'superiority',
              prizeTitle: 'جائزة الجامعة للتفوق',
            },
          },
        ],
      },

      {
        path: 'applications',
        children: [
          { path: '', component: ApplicationsManagement1SVComponent },
          { path: ':id', component: ApplicationDetails1SVComponent },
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
      { path: 'profile', component: JudgeProfileComponent },

      // ✅ جديد: تقارير المحكّم
      { path: 'reports', component: JuReportsComponent },
    { path: 'my-reports', component: MyReportsComponent },
      { path: 'authors', component: AuthorsManagementComponent },

      { path: 'assigned-applications', component: JudgeAssignedApplicationsComponentComponent },

      // ✅ تفاصيل الطلب في وضع التحكيم — نفس Component الخاص بالإدارة
      //    (ApplicationDetailsComponent) مع Reviewer Mode بدل صفحة تعديل المتقدم.
      {
        path: 'applications',
        children: [
          { path: ':id', component: ApplicationDetailsComponent },
        ],
      },

      { path: 'grievances', component: GrievanceListComponent },

      { path: 'select-prize', component: SelectPrizeComponent },
      { path: 'select-award', component: SelectAwardComponent },

      { path: 'my-applications', component: MyApplications1JudgeComponent },
      { path: 'award-details', component: AwardDetails1JudgeComponent },

      {
        path: 'scientific-publishing',
        children: [
          { path: '', component: ScientificPublishing1JudgeComponent },
          { path: 'new', component: ScientificPublishing1JudgeComponent },
          { path: ':id/edit', component: ScientificPublishing1JudgeComponent },
        ],
      },
    ],
  },

  // ==================== In-App Notifications (كل الأدوار) ====================
  // ✅ صفحة واحدة مشتركة للـ4 أدوار. الـdata.roles على نفس الـroute
  //    اللي فيه canActivate (اللي RoleGuard بيقراه).
  //    ⚠️ متضافش المسار ده لـ AppComponent.blankRoutes — لو كده
  //    الـsidebar والـnavbar (وبالتي الـbell) هيختفيوا.
  {
    path: 'notifications',
    component: NotificationsComponent,
    canActivate: [AuthGuard, RoleGuard],
    data: { roles: ['applicant', 'judge', 'supervisor', 'admin'] },
  },

  // ==================== Error Pages ====================
  // 403 — RoleGuard بيحول لها لما الدور غير مسموح.
  {
    path: 'forbidden',
    component: ForbiddenComponent,
    canActivate: [AuthGuard],
  },

  // ==================== Root ====================
  {
    path: '',
    redirectTo: '/sign-in',
    pathMatch: 'full',
  },

  // ==================== Fallback (404) ====================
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
