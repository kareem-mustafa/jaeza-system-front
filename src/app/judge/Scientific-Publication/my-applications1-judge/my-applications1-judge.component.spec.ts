import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MyApplications1JudgeComponent } from './my-applications1-judge.component';

describe('MyApplications1JudgeComponent', () => {
  let component: MyApplications1JudgeComponent;
  let fixture: ComponentFixture<MyApplications1JudgeComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [MyApplications1JudgeComponent]
    });
    fixture = TestBed.createComponent(MyApplications1JudgeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
