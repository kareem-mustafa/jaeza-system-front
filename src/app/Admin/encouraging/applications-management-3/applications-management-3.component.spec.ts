import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApplicationsManagement3Component } from './applications-management-3.component';

describe('ApplicationsManagement3Component', () => {
  let component: ApplicationsManagement3Component;
  let fixture: ComponentFixture<ApplicationsManagement3Component>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ApplicationsManagement3Component]
    });
    fixture = TestBed.createComponent(ApplicationsManagement3Component);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
