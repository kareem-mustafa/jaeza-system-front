// app.module.ts
import { NgModule, LOCALE_ID, ErrorHandler } from '@angular/core';                       // ← ضيف LOCALE_ID
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { CommonModule, registerLocaleData } from '@angular/common';        // ← ضيف registerLocaleData
import { HttpClientModule, HTTP_INTERCEPTORS } from '@angular/common/http';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';

// ✅ استيراد اللغة العربية
import localeAr from '@angular/common/locales/ar-EG';

// ✅ تسجيل اللغة العربية
registerLocaleData(localeAr, 'ar-EG');

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { SignInComponent } from './auth/sign-in/sign-in.component';
import { SignUpComponent } from './auth/sign-up/sign-up.component';
import { ForgotPasswordComponent } from './auth/forgot-password/forgot-password.component';

import { AuthInterceptor } from './core/interceptors/auth.interceptor';
import { GlobalErrorInterceptor } from './core/interceptors/global-error.interceptor';
import { GlobalErrorHandler } from './core/handlers/global-error.handler';
import { AuthService } from './core/services/auth.service';
import { SelectAwardComponent } from './applicant/Scientific-Publication/select-award-1/select-award.component';
import { SelectSectorComponent } from './applicant/global/select-sector/select-sector.component';
import { SelectPrizeComponent } from './components/select-prize/select-prize.component';
import { SidebarComponent } from './components/sidebar/sidebar.component';
import { UsersManagementComponent } from './Admin/global/users-management/users-management.component';
import { PrizesManagementComponent } from './Admin/global/prizes-management/prizes-management.component';
import { CategoriesManagementComponent } from './Admin/global/categories-management/categories-management.component';
import { CollegeDepartmentManagementComponent } from './Admin/global/college-department-management/college-department-management.component';
import { AwardsManagementComponent } from './Admin/Scientific-Publication/awards-management-1/awards-management.component';
import { AdminDashboardComponent } from './Admin/global/admin-dashboard/admin-dashboard.component';
import { SupervisorDashboardComponent } from './supervisor/global/supervisor-dashboard/supervisor-dashboard.component';
import { JudgeDashboardComponent } from './judge/global/judge-dashboard/judge-dashboard.component';
import { ApplicantDashboardComponent } from './applicant/global/applicant-dashboard/applicant-dashboard.component';
import { NavBarComponent } from './components/nav-bar/nav-bar.component';
import { JudgeProfileComponent } from './judge/global/judge-profile/judge-profile.component';
import { SupervisorProfileComponent } from './supervisor/global/supervisor-profile/supervisor-profile.component';
import { AdminProfileComponent } from './Admin/global/admin-profile/admin-profile.component';
import { ApplicantProfileComponent } from './applicant/global/applicant-profile/applicant-profile.component';
import { NotificationComponent } from './components/notification/notification.component';
import { PwaInstallComponent } from './components/pwa-install/pwa-install.component';
import { AttachmentPreviewComponent } from './components/attachment-preview/attachment-preview.component';
import { NotificationsComponent } from './shared/notifications/notifications.component';
import { AuthorsManagementComponent } from './shared/authors-management/authors-management.component';
import { MyApplicationsComponent } from './applicant/Scientific-Publication/my-applications-1/my-applications.component';
import { AwardDetailsComponent } from './applicant/Scientific-Publication/award-details-1/award-details.component';
import { ScientificPublishingComponent } from './applicant/Scientific-Publication/scientific-publishing-1/scientific-publishing.component';
import { ApplicationsManagementComponent } from './Admin/Scientific-Publication/applications-management-1/applications-management.component';
import { ApplicationDetailsComponent } from './Admin/Scientific-Publication/application-details-1/application-details.component';
import { SettingsComponent } from './Admin/global/settings/settings.component';
import { ApplicationDetails2Component } from './Admin/appreciation/application-details-2/application-details-2.component';
import { ApplicationDetails3Component } from './Admin/encouraging/application-details-3/application-details-3.component';
import { ApplicationDetails4Component } from './Admin/superiority/application-details-4/application-details-4.component';
import { ApplicationsManagement4Component } from './Admin/superiority/applications-management-4/applications-management-4.component';
import { ApplicationsManagement3Component } from './Admin/encouraging/applications-management-3/applications-management-3.component';
import { ApplicationsManagement2Component } from './Admin/appreciation/applications-management-2/applications-management-2.component';
import { AwardsManagement2Component } from './Admin/appreciation/awards-management-2/awards-management-2.component';
import { AwardsManagement3Component } from './Admin/encouraging/awards-management-3/awards-management-3.component';
import { AwardsManagement4Component } from './Admin/superiority/awards-management-4/awards-management-4.component';
import { AwardDetails2Component } from './applicant/appreciation/award-details-2/award-details-2.component';
import { MyApplications2Component } from './applicant/appreciation/my-applications-2/my-applications-2.component';
import { ServiceWorkerModule } from '@angular/service-worker';
import { ToastrModule } from 'ngx-toastr';
import { environment } from './environments/environment';
import { ApplicationsManagement1SVComponent } from './supervisor/Scientific-Publication/applications-management1-sv/applications-management1-sv.component';
import { ApplicationDetails1SVComponent } from './supervisor/Scientific-Publication/application-details1-sv/application-details1-sv.component';
import { ScientificPublishing1JudgeComponent } from './judge/Scientific-Publication/scientific-publishing1-judge/scientific-publishing1-judge.component';
import { AwardDetails1JudgeComponent } from './judge/Scientific-Publication/award-details1-judge/award-details1-judge.component';
import { MyApplications1JudgeComponent } from './judge/Scientific-Publication/my-applications1-judge/my-applications1-judge.component';
import { JudgeAssignedApplicationsComponentComponent } from './judge/Scientific-Publication/judge-assigned-applications-component/judge-assigned-applications-component.component';
import { AdminReportsComponent } from './Admin/global/admin-reports/admin-reports.component';
import { SVUserManagementComponent } from './supervisor/global/sv-user-management/sv-user-management.component';
import { SVReportsComponent } from './supervisor/global/sv-reports/sv-reports.component';
import { APReportsComponent } from './applicant/global/ap-reports/ap-reports.component';
import { JuReportsComponent } from './judge/global/ju-reports/ju-reports.component';
import { MyReportsComponent } from './judge/global/my-reports/my-reports.component';
import { NotFoundComponent } from './shared/not-found/not-found.component';
import { ForbiddenComponent } from './shared/forbidden/forbidden.component';
import { PageSpinnerComponent } from './shared/ui/page-spinner/page-spinner.component';
import { EmptyStateComponent } from './shared/ui/empty-state/empty-state.component';
import { PaginationComponent } from './shared/ui/pagination/pagination.component';
import { ModalComponent } from './shared/ui/modal/modal.component';
import { ConfirmDialogComponent } from './shared/ui/confirm-dialog/confirm-dialog.component';
import { GrievanceListComponent } from './shared/grievance-list/grievance-list.component';
import { GrievanceSubmitComponent } from './shared/grievance-submit/grievance-submit.component';
import { UploadSignedReportComponent } from './shared/upload-signed-report/upload-signed-report.component';


@NgModule({
  declarations: [
    AppComponent,
    SignInComponent,
    SignUpComponent,
    ForgotPasswordComponent,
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
    JudgeProfileComponent,
    SupervisorProfileComponent,
    AdminProfileComponent,
    ApplicantProfileComponent,
    NotificationComponent,
    PwaInstallComponent,
    AttachmentPreviewComponent,
    MyApplicationsComponent,
    AwardDetailsComponent,
    ScientificPublishingComponent,
    ApplicationsManagementComponent,
    ApplicationDetailsComponent,
    SettingsComponent,
    ApplicationDetails2Component,
    ApplicationDetails3Component,
    ApplicationDetails4Component,
    ApplicationsManagement4Component,
    ApplicationsManagement3Component,
    ApplicationsManagement2Component,
    AwardsManagement2Component,
    AwardsManagement3Component,
    AwardsManagement4Component,
    AwardDetails2Component,
    MyApplications2Component,
    ApplicationsManagement1SVComponent,
    ApplicationDetails1SVComponent,
    ScientificPublishing1JudgeComponent,
    AwardDetails1JudgeComponent,
    MyApplications1JudgeComponent,
    JudgeAssignedApplicationsComponentComponent,
    AdminReportsComponent,
    SVUserManagementComponent,
    SVReportsComponent,
    APReportsComponent,
    JuReportsComponent,
    MyReportsComponent,
    // ✅ صفحة الإشعارات (مشتركة لكل الأدوار)
    NotificationsComponent,
    AuthorsManagementComponent,
    // ✅ صفحات الأخطاء (404 / 403)
    NotFoundComponent,
    ForbiddenComponent,
    PageSpinnerComponent,
    EmptyStateComponent,
    PaginationComponent,
    ModalComponent,
    ConfirmDialogComponent,
    // ✅ صفحة التظلمات (مشتركة لكل الأدوار)
    GrievanceListComponent,
    // ✅ زر/مودال تقديم الاعتراض
    GrievanceSubmitComponent,
    // ✅ زر رفع التقرير الموقّع (بعد الإمضاء)
    UploadSignedReportComponent,
  ],
  imports: [
    BrowserModule,
    BrowserAnimationsModule,
    CommonModule,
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
    ServiceWorkerModule.register('ngsw-worker.js', {
    enabled: environment.production,
    registrationStrategy: 'registerWhenStable:30000'
  })
  ],
  providers: [
    AuthService,
    {
      provide: HTTP_INTERCEPTORS,
      useClass: AuthInterceptor,
      multi: true
    },
    {
      provide: HTTP_INTERCEPTORS,
      useClass: GlobalErrorInterceptor,
      multi: true
    },
    {
      provide: ErrorHandler,
      useClass: GlobalErrorHandler
    },
    // ✅ اللغة العربية للتواريخ
    {
      provide: LOCALE_ID,
      useValue: 'ar-EG'
    }
  ],
  bootstrap: [AppComponent]
})
export class AppModule { }
