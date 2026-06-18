import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MedecinHeader } from './medecin-header';

describe('MedecinHeader', () => {
  let component: MedecinHeader;
  let fixture: ComponentFixture<MedecinHeader>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MedecinHeader]
    })
    .compileComponents();

    fixture = TestBed.createComponent(MedecinHeader);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
