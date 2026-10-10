import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { MyApplications1JudgeComponent } from './my-applications1-judge.component';

describe('MyApplications1JudgeComponent', () => {
  let component: MyApplications1JudgeComponent;
  let fixture: ComponentFixture<MyApplications1JudgeComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [MyApplications1JudgeComponent],
      imports: [FormsModule],
      providers: [provideHttpClient(), provideHttpClientTesting()],
      schemas: [NO_ERRORS_SCHEMA]
    });
    fixture = TestBed.createComponent(MyApplications1JudgeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
