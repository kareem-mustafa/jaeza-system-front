import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { JudgeDashboardComponent } from './judge-dashboard.component';

describe('JudgeDashboardComponent', () => {
  let component: JudgeDashboardComponent;
  let fixture: ComponentFixture<JudgeDashboardComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [JudgeDashboardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
      schemas: [NO_ERRORS_SCHEMA]
    });
    fixture = TestBed.createComponent(JudgeDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
