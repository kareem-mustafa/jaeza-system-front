import { ComponentFixture, TestBed } from '@angular/core/testing';

import { JudgeAssignedApplicationsComponentComponent } from './judge-assigned-applications-component.component';

describe('JudgeAssignedApplicationsComponentComponent', () => {
  let component: JudgeAssignedApplicationsComponentComponent;
  let fixture: ComponentFixture<JudgeAssignedApplicationsComponentComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [JudgeAssignedApplicationsComponentComponent]
    });
    fixture = TestBed.createComponent(JudgeAssignedApplicationsComponentComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
