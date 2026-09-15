import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AwardsManagement3Component } from './awards-management-3.component';

describe('AwardsManagement3Component', () => {
  let component: AwardsManagement3Component;
  let fixture: ComponentFixture<AwardsManagement3Component>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [AwardsManagement3Component]
    });
    fixture = TestBed.createComponent(AwardsManagement3Component);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
