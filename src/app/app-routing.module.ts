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
import { ScientificPublishingComponent } from './applicant/Scientific-Publication/scientific-publishing-1/scientific-publishing.component';

// Admin - Global
import { SettingsComponent } from './Admin/global/settings/settings.component';
import { AdminDashboardComponent } from './Admin/global/admin-dashboard/admin-dashboard.component';
import { UsersManagementComponent } from './Admin/global/users-management/users-management.component';
import { PrizesManagementComponent } from './Admin/global/prizes-management/prizes-management.component';
import { CategoriesManagementComponent } from './Admin/global/categories-management/categories-management.component';
import { AdminProfileComponent } from './Admin/global/admin-profile/admin-profile.component';

// Admin - Awards (4 types)
import { AwardsManagementComponent }  from './Admin/Scientific-Publication/awards-management-1/awards-management.component';
import { AwardsManagement2Component } from './Admin/appreciation/awards-management-2/awards-management-2.component';
import { AwardsManagement3Component } from './Admin/encouraging/awards-management-3/awards-management-3.component';
import { AwardsManagement4Component } from './Admin/superiority/awards-management-4/awards-management-4.component';

// Admin - Applications
import { ApplicationsManagementComponent } from './Admin/Scientific-Publication/applications-management-1/applications-management.component';
import { ApplicationDetailsComponent } from './Admin/Scientific-Publication/application-details-1/application-details.component';

// Supervisor
import { SupervisorDashboardComponent } from './supervisor/supervisor-dashboard/supervisor-dashboard.component';
import { SupervisorProfileComponent } from './supervisor/supervisor-profile/supervisor-profile.component';

// Judge
import { JudgeDashboardComponent } from './judge/judge-dashboard/judge-dashboard.component';
import { JudgeProfileComponent } from './judge/judge-profile/judge-profile.component';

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
    canActivate: [AuthGuard],
    data: { roles: ['applicant'] },
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: ApplicantDashboardComponent },

      { path: 'my-applications', component: MyApplicationsComponent },
      { path: 'award-details', component: AwardDetailsComponent },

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
      { path: 'profile', component: AdminProfileComponent },
      { path: 'settings', component: SettingsComponent },

      // =========================================================
      // ✅ إدارة الجوائز حسب النوع (متداخلة - nested)
      // =========================================================
      {
        path: 'awards',
        children: [
          // الافتراضي: النشر العلمي
          {
            path: '',
            redirectTo: 'scientific-publishing',
            pathMatch: 'full',
          },

          // 1) جائزة مساهمة تكليف النشر العلمى
          {
            path: 'scientific-publishing',
            component: AwardsManagementComponent,
            data: {
              prizeType: 'scientific-publishing',
              prizeTitle: 'جائزة مساهمة تكليف النشر العلمى',
            },
          },

          // 2) جائزة الجامعة التقديرية
          {
            path: 'appreciation',
            component: AwardsManagement2Component,
            data: {
              prizeType: 'appreciation',
              prizeTitle: 'جائزة الجامعة التقديرية',
            },
          },

          // 3) جائزة الجامعة التشجيعية
          {
            path: 'encouraging',
            component: AwardsManagement3Component,
            data: {
              prizeType: 'encouraging',
              prizeTitle: 'جائزة الجامعة التشجيعية',
            },
          },

          // 4) جائزة الجامعة للتفوق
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

      // ========== إدارة طلبات النشر العلمي ==========
      {
        path: 'applications',
        children: [
          { path: '', component: ApplicationsManagementComponent },
          { path: ':id', component: ApplicationDetailsComponent },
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
      { path: 'profile', component: SupervisorProfileComponent },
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
    ],
  },

  // ==================== Root ====================
  {
    path: '',
    redirectTo: '/sign-in',
    pathMatch: 'full',
  },

  // ==================== Fallback ====================
  { path: '**', redirectTo: '/sign-in' },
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
