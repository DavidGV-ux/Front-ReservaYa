// T-11 (RNF-13): la reserva no se envía sin aceptar el tratamiento de datos (Habeas Data),
// y cuando se acepta viaja el consentimiento con su fecha.
import { PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslateService } from '@ngx-translate/core';
import { NEVER } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../../core/auth/auth.service';
import { MOCK_PROFESSIONALS, MOCK_SERVICES, MOCK_TENANT } from '../../../../shared/mocks/tenant.mock';
import { AvailabilityService } from '../../services/availability.service';
import { BookingService } from '../../services/booking.service';
import { PaymentSessionService } from '../../services/payment-session.service';
import { PortalDataService } from '../../services/portal-data.service';
import { TenantService } from '../../services/tenant.service';
import { WompiCheckoutService } from '../../services/wompi-checkout.service';
import { BookingPage } from './booking.page';

// Acceso a los miembros protegidos/privados del componente solo para la prueba.
type PageInternals = {
  selService: { set(v: unknown): void };
  selProfessional: { set(v: unknown): void };
  selSlot: { set(v: unknown): void };
  contactForm: {
    patchValue(v: Record<string, unknown>): void;
    valid: boolean;
    controls: Record<string, { errors: Record<string, unknown> | null }>;
  };
  pay(): void;
};

describe('Reserva y consentimiento Habeas Data (T-11)', () => {
  let create: ReturnType<typeof vi.fn>;
  let page: PageInternals;

  beforeEach(() => {
    create = vi.fn(() => NEVER);
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map(), queryParamMap: new Map() } } },
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: TenantService, useValue: { currentTenant: signal(MOCK_TENANT) } },
        { provide: PortalDataService, useValue: {} },
        { provide: AvailabilityService, useValue: {} },
        { provide: BookingService, useValue: { create, paymentIntent: () => null } },
        { provide: PaymentSessionService, useValue: {} },
        { provide: WompiCheckoutService, useValue: {} },
        { provide: MatSnackBar, useValue: { open: vi.fn() } },
        { provide: TranslateService, useValue: { instant: (k: string) => k, getCurrentLang: () => 'es' } },
        { provide: AuthService, useValue: { hasAccessToken: true, isAuthenticated: () => true } },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });
    page = TestBed.runInInjectionContext(() => new BookingPage()) as unknown as PageInternals;
    page.selService.set(MOCK_SERVICES[0]);
    page.selProfessional.set(MOCK_PROFESSIONALS[0]);
    page.selSlot.set({ start: new Date('2026-12-01T15:00:00Z'), available: true });
    page.contactForm.patchValue({ name: 'Ana Pérez', phone: '3001112233', email: 'ana@example.com' });
  });

  it('el formulario es inválido mientras la casilla no esté marcada', () => {
    expect(page.contactForm.valid).toBe(false);
    expect(page.contactForm.controls['habeasData'].errors).toEqual({ required: true });
  });

  it('no envía la reserva sin consentimiento', () => {
    page.pay();
    expect(create).not.toHaveBeenCalled();
  });

  it('con la casilla marcada envía la reserva con el consentimiento y su fecha', () => {
    page.contactForm.patchValue({ habeasData: true });
    expect(page.contactForm.valid).toBe(true);
    page.pay();
    expect(create).toHaveBeenCalledTimes(1);
    const clientInfo = create.mock.calls[0][0].clientInfo;
    expect(clientInfo.habeasDataConsent).toBe(true);
    expect(Number.isNaN(Date.parse(clientInfo.habeasDataConsentAt))).toBe(false);
  });
});
