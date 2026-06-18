import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ValidationRdv } from './validation-rdv';

describe('ValidationRdv', () => {
  let component: ValidationRdv;
  let fixture: ComponentFixture<ValidationRdv>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ValidationRdv]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ValidationRdv);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
