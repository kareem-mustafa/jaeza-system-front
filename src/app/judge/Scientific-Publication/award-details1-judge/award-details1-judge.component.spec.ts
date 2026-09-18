import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AwardDetails1JudgeComponent } from './award-details1-judge.component';

describe('AwardDetails1JudgeComponent', () => {
  let component: AwardDetails1JudgeComponent;
  let fixture: ComponentFixture<AwardDetails1JudgeComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [AwardDetails1JudgeComponent]
    });
    fixture = TestBed.createComponent(AwardDetails1JudgeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
