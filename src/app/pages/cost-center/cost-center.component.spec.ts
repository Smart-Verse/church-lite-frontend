import {ComponentFixture, TestBed} from '@angular/core/testing';
import {RegisterService} from '../../services/register/register.service';

import {CostCenterComponent} from './cost-center.component';

describe('CostCenterComponent', () => {
  let component: CostCenterComponent;
  let fixture: ComponentFixture<CostCenterComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CostCenterComponent],
      providers: [
        {provide: RegisterService, useValue: {getModel: () => ({fields: []})}},
      ],
    })
      .compileComponents();

    fixture = TestBed.createComponent(CostCenterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
