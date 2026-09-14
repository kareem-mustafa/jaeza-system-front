import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AvailableAwardsComponent } from './available-awards.component';

describe('AvailableAwardsComponent', () => {
  let component: AvailableAwardsComponent;
  let fixture: ComponentFixture<AvailableAwardsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [AvailableAwardsComponent]
    });
    fixture = TestBed.createComponent(AvailableAwardsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
