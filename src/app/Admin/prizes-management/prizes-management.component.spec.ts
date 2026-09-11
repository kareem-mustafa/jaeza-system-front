import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PrizesManagementComponent } from './prizes-management.component';

describe('PrizesManagementComponent', () => {
  let component: PrizesManagementComponent;
  let fixture: ComponentFixture<PrizesManagementComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [PrizesManagementComponent]
    });
    fixture = TestBed.createComponent(PrizesManagementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
