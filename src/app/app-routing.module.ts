import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

// Auth components
import { SignInComponent } from './auth/sign-in/sign-in.component';
import { SignUpComponent } from './auth/sign-up/sign-up.component';
import { ForgotPasswordComponent } from './auth/forgot-password/forgot-password.component';

// Applicant
import { SelectAwardComponent } from './applicant/select-award/select-award.component';
import { SelectPrizeComponent } from './applicant/select-prize/select-prize.component';
import { SelectSectorComponent } from './applicant/select-sector/select-sector.component';
import { ApplicantDashboardComponent } from './applicant/applicant-dashboard/applicant-dashboard.component';
import { ApplicantProfileComponent } from './applicant/applicant-profile/applicant-profile.component';
import { AwardDetailsComponent } from './applicant/award-details/award-details.component';
import { MyApplicationsComponent } from './applicant/my-applications/my-applications.component';
// ✅ Scientific Publishing - جديد
import { ScientificPublishingComponent } from './applicant/scientific-publishing/scientific-publishing.component';

// Admin
import { AdminDashboardComponent } from './Admin/admin-dashboard/admin-dashboard.component';
import { UsersManagementComponent } from './Admin/users-management/users-management.component';
import { PrizesManagementComponent } from './Admin/prizes-management/prizes-management.component';
import { CategoriesManagementComponent } from './Admin/categories-management/categories-management.component';
import { AwardsManagementComponent } from './Admin/awards-management/awards-management.component';
import { AdminProfileComponent } from './Admin/admin-profile/admin-profile.component';
import { ApplicationsManagementComponent } from './Admin/applications-management/applications-management.component';

// ✅ جديد — تفاصيل الطلب
import { ApplicationDetailsComponent } from './Admin/application-details/application-details.component';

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

  // ==================== Applicant ====================
  {
    path: 'applicant',
    canActivate: [AuthGuard],
    data: { roles: ['applicant'] },
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: ApplicantDashboardComponent },

      // ✅ جديد
      { path: 'my-applications', component: MyApplicationsComponent },
      { path: 'award-details', component: AwardDetailsComponent },

      // ✅ Scientific Publishing - جديد
      {
        path: 'scientific-publishing',
        children: [
          { path: '', component: ScientificPublishingComponent },
          { path: 'new', component: ScientificPublishingComponent },
          { path: ':id/edit', component: ScientificPublishingComponent },
        ],
      },

      // التدفق الحالي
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
      { path: 'awards', component: AwardsManagementComponent },
      { path: 'profile', component: AdminProfileComponent },

      // ✅ إدارة طلبات النشر العلمي
      {
        path: 'applications',
        children: [
          // قائمة الطلبات
          {
            path: '',
            component: ApplicationsManagementComponent,
          },
          // تفاصيل طلب
          {
            path: ':id',
            component: ApplicationDetailsComponent,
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
