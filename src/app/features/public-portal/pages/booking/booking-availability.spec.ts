import { PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import Swal from 'sweetalert2';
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

vi.mock('sweetalert2', () => ({ default: { fire: vi.fn(async () => ({})) } }));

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

  beforeEach(() => {
    slotsFor = vi.fn(() => of([slot]));
    create = vi.fn(() => of({}));
    vi.mocked(Swal.fire).mockClear();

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
    page = fixture.componentInstance as unknown as PageInternals;
    page.selService.set(MOCK_SERVICES[0]);
    page.selProfessional.set(MOCK_PROFESSIONALS[0]);
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
  });

  it('pinta los horarios ocupados en gris con el motivo', () => {
    page.slotsList.set([{ ...slot, available: false, reason: 'booked' }]);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('.slot-grid__slot') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.classList.contains('slot-grid__slot--unavailable')).toBe(true);
    expect(button.textContent).toContain('booking.slot_booked');
  });

  it('muestra el motivo correcto en cada horario gris', () => {
    page.slotsList.set([
      { ...slot, available: false, reason: 'booked' },
      { ...slot, start: new Date('2026-12-01T09:30:00-05:00'), available: false, reason: 'block' },
      { ...slot, start: new Date('2026-12-01T10:00:00-05:00'), available: false, reason: 'past' },
    ]);
    fixture.detectChanges();

    const labels = Array.from<Element>(
      fixture.nativeElement.querySelectorAll('.slot-grid__slot-reason'),
    ).map((node) => node.textContent?.trim());
    expect(labels).toEqual(['booking.slot_booked', 'booking.slot_blocked', 'booking.slot_past']);
  });

  it('aclara en la selección que el horario se aparta al pagar', () => {
    page.slotsList.set([slot]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.booking__slot-note')?.textContent).toContain(
      'booking.slot_hold_notice',
    );
  });

  it('libera la selección y avisa con SweetAlert si otro usuario toma el horario', async () => {
    page.onDaySelect(new Date('2026-12-01T00:00:00-05:00'));
    page.selSlot.set(slot);
    slotsFor.mockReturnValue(of([{ ...slot, available: false, reason: 'booked' }]));

    page.refreshSlots();

    expect(page.selSlot()).toBeNull();
    await vi.waitFor(() =>
      expect(Swal.fire).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'booking.slot_taken', icon: 'warning' }),
      ),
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
