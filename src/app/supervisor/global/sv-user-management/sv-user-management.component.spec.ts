import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SVUserManagementComponent } from './sv-user-management.component';

describe('SVUserManagementComponent', () => {
  let component: SVUserManagementComponent;
  let fixture: ComponentFixture<SVUserManagementComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [SVUserManagementComponent]
    });
    fixture = TestBed.createComponent(SVUserManagementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
