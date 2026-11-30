import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../core/config/environment';
import { BackendAppointment } from '../../../core/http/api-mappers';
import { LanguageService } from '../../../core/i18n/language.service';
import { MOCK_APPOINTMENTS } from '../../../shared/mocks/dashboard.mock';
import { MOCK_TENANT } from '../../../shared/mocks/tenant.mock';
import { AvailabilityService } from './availability.service';
import { BookingService } from './booking.service';
import { TenantService } from './tenant.service';

const TENANT_ID = 'tenant-1';

function backendAppointment(overrides: Partial<BackendAppointment> = {}): BackendAppointment {
  const a = MOCK_APPOINTMENTS[0];
  return {
    id: 'appt-1',
    tenantId: TENANT_ID,
    professionalId: a.professionalId,
    serviceId: a.serviceId,
    serviceSnapshot: a.serviceSnapshot,
    commissionRateSnapshot: 0.05,
    planIdSnapshot: 'basico',
    startTime: a.startTime,
    endTime: a.endTime,
    status: 'confirmed',
    paymentStatus: 'approved',
    ...overrides,
  };
}

describe('BookingService contra la API real', () => {
  let service: BookingService;
  let http: HttpTestingController;
  const currentTenant = signal<{ tenantId: string } | null>({ tenantId: TENANT_ID });
  const originalMock = environment.useMockBackend;

  beforeEach(() => {
    environment.useMockBackend = false;
    currentTenant.set({ tenantId: TENANT_ID });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LanguageService, useValue: { currentLanguage: () => 'es' } },
        { provide: TenantService, useValue: { currentTenant } },
        { provide: AvailabilityService, useValue: {} },
      ],
    });
    service = TestBed.inject(BookingService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    environment.useMockBackend = originalMock;
  });

  it('crea la reserva enviando el consentimiento Habeas Data y la hora en ISO', async () => {
    const start = new Date('2026-12-01T15:00:00Z');
    const result = firstValueFrom(
      service.create({
        tenantId: TENANT_ID,
        serviceId: 'svc-1',
        professionalId: 'pro-1',
        startTime: start,
        clientInfo: { name: 'Ana', phone: '+573001112233', habeasDataConsent: true },
      }),
    );
    const req = http.expectOne('/api/public/tenant-1/appointments');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.startTime).toBe('2026-12-01T15:00:00.000Z');
    expect(req.request.body.clientInfo.habeasDataConsent).toBe(true);
    expect(typeof req.request.body.clientInfo.habeasDataConsentAt).toBe('string');
    expect(req.request.body.source).toBe('web');
    req.flush({
      appointment: backendAppointment({ status: 'pending_payment', paymentStatus: 'pending', paymentReference: 'REF-1' }),
      intent: { advanceAmount: 6000, currency: 'COP' },
    });

    const appointment = await result;
    expect(appointment.status).toBe('pending_payment');
    expect(service.paymentIntent()).toMatchObject({ advanceAmount: 6000, currency: 'COP', paymentReference: 'REF-1' });
  });

  it('el cliente cancela por la ruta pública enviando la cabecera del negocio', async () => {
    const result = firstValueFrom(service.cancel(backendAppointment() as never, 'client', '  viaje  '));
    const req = http.expectOne('/api/public/tenant-1/appointments/appt-1/cancel');
    expect(req.request.headers.get('x-tenant-id')).toBe(TENANT_ID);
    expect(req.request.body).toEqual({ reason: 'viaje' });
    req.flush(backendAppointment({ status: 'cancelled' }));
    expect((await result).status).toBe('cancelled');
  });

  it('el dueño y el profesional cancelan por sus propias rutas', async () => {
    for (const by of ['business', 'professional'] as const) {
      const result = firstValueFrom(service.cancel(backendAppointment() as never, by));
      const route = by === 'business' ? 'owner' : by;
      const req = http.expectOne(`/api/${route}/tenant-1/appointments/appt-1/cancel`);
      expect(req.request.headers.get('x-tenant-id')).toBe(TENANT_ID);
      expect(req.request.body).toEqual({});
      req.flush(backendAppointment({ status: 'cancelled' }));
      await result;
    }
  });

  it('el historial consulta el negocio actual sin enviar datos del cliente en la URL', async () => {
    const result = firstValueFrom(service.history());
    const req = http.expectOne('/api/public/tenant-1/appointments/history');
    expect(req.request.method).toBe('GET');
    req.flush([backendAppointment()]);
    expect(await result).toHaveLength(1);
  });

  it('sin negocio seleccionado el historial queda vacío y no llama a la API', async () => {
    currentTenant.set(null);
    expect(await firstValueFrom(service.history())).toEqual([]);
  });
});

describe('BookingService en modo demostración', () => {
  const originalMock = environment.useMockBackend;

  beforeEach(() => {
    environment.useMockBackend = true;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LanguageService, useValue: { currentLanguage: () => 'es' } },
        { provide: TenantService, useValue: { currentTenant: signal(MOCK_TENANT) } },
      ],
    });
  });

  afterEach(() => {
    environment.useMockBackend = originalMock;
  });

  it('una cita cancelada se refleja al volver a listar el historial', async () => {
    const service = TestBed.inject(BookingService);
    const target = { ...MOCK_APPOINTMENTS[0], status: 'confirmed' as const };
    await firstValueFrom(service.cancel(target, 'client'));
    const history = await firstValueFrom(service.history());
    expect(history.find((a) => a.id === target.id)?.status).toBe('cancelled');
  });
});
