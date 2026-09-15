import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApplicationsManagement4Component } from './applications-management-4.component';

describe('ApplicationsManagement4Component', () => {
  let component: ApplicationsManagement4Component;
  let fixture: ComponentFixture<ApplicationsManagement4Component>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ApplicationsManagement4Component]
    });
    fixture = TestBed.createComponent(ApplicationsManagement4Component);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
