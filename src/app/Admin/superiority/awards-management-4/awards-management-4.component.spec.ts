import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AwardsManagement4Component } from './awards-management-4.component';

describe('AwardsManagement4Component', () => {
  let component: AwardsManagement4Component;
  let fixture: ComponentFixture<AwardsManagement4Component>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [AwardsManagement4Component]
    });
    fixture = TestBed.createComponent(AwardsManagement4Component);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
