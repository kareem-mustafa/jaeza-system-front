import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { ApplicationsManagement1SVComponent } from './applications-management1-sv.component';

describe('ApplicationsManagement1SVComponent', () => {
  let component: ApplicationsManagement1SVComponent;
  let fixture: ComponentFixture<ApplicationsManagement1SVComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ApplicationsManagement1SVComponent],
      imports: [FormsModule, ReactiveFormsModule],
      providers: [provideHttpClient(), provideHttpClientTesting()],
      schemas: [NO_ERRORS_SCHEMA]
    });
    fixture = TestBed.createComponent(ApplicationsManagement1SVComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
