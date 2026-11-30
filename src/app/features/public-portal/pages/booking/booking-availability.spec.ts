import { PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../../core/auth/auth.service';
import { MOCK_PROFESSIONALS, MOCK_SERVICES, MOCK_TENANT } from '../../../../shared/mocks/tenant.mock';
import { AvailabilityService, SlotView } from '../../services/availability.service';
import { BookingService } from '../../services/booking.service';
import { PaymentSessionService } from '../../services/payment-session.service';
import { PortalDataService } from '../../services/portal-data.service';
import { TenantService } from '../../services/tenant.service';
import { WompiCheckoutService } from '../../services/wompi-checkout.service';
import { BookingPage } from './booking.page';

type PageInternals = {
  selService: { set(v: unknown): void };
  selProfessional: { set(v: unknown): void };
  slotsList: { set(v: SlotView[]): void };
  selSlot: { set(v: SlotView | null): void; (): SlotView | null };
  contactForm: { patchValue(v: Record<string, unknown>): void };
  onDaySelect(day: Date): void;
  refreshSlots(): void;
  pay(): void;
};

const slot: SlotView = {
  start: new Date('2026-12-01T09:00:00-05:00'),
  end: new Date('2026-12-01T12:00:00-05:00'),
  available: true,
  blocked: false,
};

describe('Disponibilidad de horarios en tiempo real', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<BookingPage>>;
  let page: PageInternals;
  let slotsFor: ReturnType<typeof vi.fn>;
  let create: ReturnType<typeof vi.fn>;
  let snackbar: { open: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    slotsFor = vi.fn(() => of([slot]));
    create = vi.fn(() => of({}));

    TestBed.configureTestingModule({
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: new Map(),
              queryParamMap: new Map([['servicio', MOCK_SERVICES[0].id]]),
            },
          },
        },
        { provide: Router, useValue: { url: '/', navigate: vi.fn(), navigateByUrl: vi.fn() } },
        {
          provide: TenantService,
          useValue: { currentTenant: signal(MOCK_TENANT), resolve: () => of(MOCK_TENANT) },
        },
        { provide: PortalDataService, useValue: { services: () => of(MOCK_SERVICES) } },
        { provide: AvailabilityService, useValue: { slotsFor } },
        { provide: BookingService, useValue: { create, paymentIntent: () => null } },
        { provide: PaymentSessionService, useValue: {} },
        { provide: WompiCheckoutService, useValue: {} },
        {
          provide: TranslateService,
          useValue: {
            get: (key: string) => of(key),
            translate: (key: string) => () => key,
            instant: (key: string) => key,
            getCurrentLang: () => 'es',
          },
        },
        {
          provide: AuthService,
          useValue: {
            ready: Promise.resolve(),
            hasAccessToken: true,
            isAuthenticated: () => true,
            login: () => of(true),
          },
        },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });
    fixture = TestBed.createComponent(BookingPage);
    snackbar = fixture.debugElement.injector.get(MatSnackBar) as unknown as { open: ReturnType<typeof vi.fn> };
    vi.spyOn(snackbar, 'open').mockReturnValue(undefined as never);
    page = fixture.componentInstance as unknown as PageInternals;
    page.selService.set(MOCK_SERVICES[0]);
    page.selProfessional.set(MOCK_PROFESSIONALS[0]);
  });

  afterEach(() => fixture.destroy());

  it('pinta los horarios ocupados en gris con el motivo', () => {
    page.slotsList.set([{ ...slot, available: false, reason: 'booked' }]);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('.slot-grid__slot') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.classList.contains('slot-grid__slot--unavailable')).toBe(true);
    expect(button.textContent).toContain('booking.slot_booked');
  });

  it('libera la selección y avisa si otro usuario toma el horario', () => {
    page.onDaySelect(new Date('2026-12-01T00:00:00-05:00'));
    page.selSlot.set(slot);
    slotsFor.mockReturnValue(of([{ ...slot, available: false, reason: 'booked' }]));

    page.refreshSlots();

    expect(page.selSlot()).toBeNull();
    expect(snackbar.open).toHaveBeenCalledWith(
      'booking.slot_taken',
      'OK',
      { panelClass: 'app-error' },
    );
  });

  it('no envía la reserva cuando el horario seleccionado ya no está disponible', () => {
    page.onDaySelect(new Date('2026-12-01T00:00:00-05:00'));
    page.selSlot.set(slot);
    page.contactForm.patchValue({
      name: 'Ana Pérez',
      phone: '3001112233',
      phoneCountry: '57',
      habeasData: true,
    });
    slotsFor.mockReturnValue(of([{ ...slot, available: false, reason: 'booked' }]));
    page.refreshSlots();

    page.pay();

    expect(create).not.toHaveBeenCalled();
  });
});
