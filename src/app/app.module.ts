// app.module.ts
import { NgModule, LOCALE_ID } from '@angular/core';                       // ← ضيف LOCALE_ID
import { BrowserModule } from '@angular/platform-browser';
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
import { AuthService } from './core/services/auth.service';
import { SelectAwardComponent } from './applicant/select-award/select-award.component';
import { SelectSectorComponent } from './applicant/select-sector/select-sector.component';
import { SelectPrizeComponent } from './applicant/select-prize/select-prize.component';
import { SidebarComponent } from './components/sidebar/sidebar.component';
import { UsersManagementComponent } from './Admin/users-management/users-management.component';
import { PrizesManagementComponent } from './Admin/prizes-management/prizes-management.component';
import { CategoriesManagementComponent } from './Admin/categories-management/categories-management.component';
import { AwardsManagementComponent } from './Admin/awards-management/awards-management.component';
import { AdminDashboardComponent } from './Admin/admin-dashboard/admin-dashboard.component';
import { SupervisorDashboardComponent } from './supervisor/supervisor-dashboard/supervisor-dashboard.component';
import { JudgeDashboardComponent } from './judge/judge-dashboard/judge-dashboard.component';
import { ApplicantDashboardComponent } from './applicant/applicant-dashboard/applicant-dashboard.component';
import { NavBarComponent } from './components/nav-bar/nav-bar.component';
import { JudgeProfileComponent } from './judge/judge-profile/judge-profile.component';
import { SupervisorProfileComponent } from './supervisor/supervisor-profile/supervisor-profile.component';
import { AdminProfileComponent } from './Admin/admin-profile/admin-profile.component';
import { ApplicantProfileComponent } from './applicant/applicant-profile/applicant-profile.component';
import { NotificationComponent } from './components/notification/notification.component';
import { MyApplicationsComponent } from './applicant/my-applications/my-applications.component';
import { AwardDetailsComponent } from './applicant/award-details/award-details.component';
import { ScientificPublishingComponent } from './applicant/scientific-publishing/scientific-publishing.component';
import { ApplicationsManagementComponent } from './Admin/applications-management/applications-management.component';
import { ApplicationDetailsComponent } from './Admin/application-details/application-details.component';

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
    MyApplicationsComponent,
    AwardDetailsComponent,
    ScientificPublishingComponent,
    ApplicationsManagementComponent,
    ApplicationDetailsComponent,
  ],
  imports: [
    BrowserModule,
    CommonModule,
    AppRoutingModule,
    HttpClientModule,
    FormsModule,
    ReactiveFormsModule
  ],
  providers: [
    AuthService,
    {
      provide: HTTP_INTERCEPTORS,
      useClass: AuthInterceptor,
      multi: true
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
