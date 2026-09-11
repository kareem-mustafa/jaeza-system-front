import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AwardsManagementComponent } from './awards-management.component';

describe('AwardsManagementComponent', () => {
  let component: AwardsManagementComponent;
  let fixture: ComponentFixture<AwardsManagementComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [AwardsManagementComponent]
    });
    fixture = TestBed.createComponent(AwardsManagementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
