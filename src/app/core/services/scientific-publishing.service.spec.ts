import { TestBed } from '@angular/core/testing';

import { ScientificPublishingService } from './scientific-publishing.service';

describe('ScientificPublishingService', () => {
  let service: ScientificPublishingService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ScientificPublishingService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
