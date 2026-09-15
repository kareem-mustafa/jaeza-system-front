import { TestBed } from '@angular/core/testing';

import { SelectedPrizeService } from './selected-prize.service';

describe('SelectedPrizeService', () => {
  let service: SelectedPrizeService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SelectedPrizeService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
