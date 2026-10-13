import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { JudgeReportsComponent } from './judge-reports.component';

describe('JudgeReportsComponent', () => {
  let component: JudgeReportsComponent;
  let fixture: ComponentFixture<JudgeReportsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [JudgeReportsComponent],
      imports: [FormsModule],
      providers: [provideHttpClient(), provideHttpClientTesting()],
      schemas: [NO_ERRORS_SCHEMA]
    });
    fixture = TestBed.createComponent(JudgeReportsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
