import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MedecinSidebar } from './medecin-sidebar';

describe('MedecinSidebar', () => {
  let component: MedecinSidebar;
  let fixture: ComponentFixture<MedecinSidebar>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MedecinSidebar]
    })
    .compileComponents();

    fixture = TestBed.createComponent(MedecinSidebar);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
