import {ComponentFixture, TestBed} from '@angular/core/testing';
import {RegisterService} from '../../services/register/register.service';

import {PagePlanAccountComponent} from './page-plan-account.component';

describe('PagePlanAccountComponent', () => {
  let component: PagePlanAccountComponent;
  let fixture: ComponentFixture<PagePlanAccountComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PagePlanAccountComponent],
      providers: [
        {provide: RegisterService, useValue: {getModel: () => ({fields: []})}},
      ],
    })
      .compileComponents();

    fixture = TestBed.createComponent(PagePlanAccountComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
