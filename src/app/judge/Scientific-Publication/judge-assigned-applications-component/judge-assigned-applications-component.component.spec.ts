import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { JudgeAssignedApplicationsComponentComponent } from './judge-assigned-applications-component.component';

describe('JudgeAssignedApplicationsComponentComponent', () => {
  let component: JudgeAssignedApplicationsComponentComponent;
  let fixture: ComponentFixture<JudgeAssignedApplicationsComponentComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [JudgeAssignedApplicationsComponentComponent],
      imports: [FormsModule, ReactiveFormsModule],
      providers: [provideHttpClient(), provideHttpClientTesting()],
      schemas: [NO_ERRORS_SCHEMA]
    });
    fixture = TestBed.createComponent(JudgeAssignedApplicationsComponentComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
