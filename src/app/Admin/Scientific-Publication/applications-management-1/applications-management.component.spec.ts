import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { ApplicationsManagementComponent } from './applications-management.component';

describe('ApplicationsManagementComponent', () => {
  let component: ApplicationsManagementComponent;
  let fixture: ComponentFixture<ApplicationsManagementComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ApplicationsManagementComponent],
      imports: [ReactiveFormsModule],
      providers: [provideHttpClient(), provideHttpClientTesting()],
      schemas: [NO_ERRORS_SCHEMA]
    });
    fixture = TestBed.createComponent(ApplicationsManagementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
