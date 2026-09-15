import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AwardsManagement2Component } from './awards-management-2.component';

describe('AwardsManagement2Component', () => {
  let component: AwardsManagement2Component;
  let fixture: ComponentFixture<AwardsManagement2Component>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [AwardsManagement2Component]
    });
    fixture = TestBed.createComponent(AwardsManagement2Component);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
