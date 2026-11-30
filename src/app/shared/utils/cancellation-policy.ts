import { Appointment, Cancellation, Tenant } from '../models/domain.model';

const HOUR_MS = 3_600_000;
const DEFAULT_WINDOW_HOURS = 24;
const DEFAULT_UPFRONT_PERCENT = 30;

export type CancellationActor = 'client' | 'business' | 'professional';
export type CancellationPolicy =
  | 'client_within_window'
  | 'client_outside_window'
  | 'tenant_cancelled';

export interface CancellationEstimate {
  policy: CancellationPolicy;
  withinWindow: boolean;
  windowHours: number;
  /** Anticipo pagado (0 si el pago no está aprobado). */
  advancePaid: number;
  refundAmount: number;
}

/** Estados en los que el back acepta cancelar (ver cancelAppointment en booking.usecases). */
export function isCancellable(appointment: Appointment, now = new Date()): boolean {
  return (
    (appointment.status === 'confirmed' || appointment.status === 'pending_payment') &&
    new Date(appointment.startTime).getTime() > now.getTime()
  );
}

/**
 * Vista previa de la política del negocio: el cliente recibe el anticipo si cancela
 * con `cancellationWindowHours` de anticipación; el negocio siempre lo reembolsa.
 * El valor definitivo lo devuelve el back en `appointment.cancellation`.
 */
export function estimateCancellation(
  appointment: Appointment,
  tenant: Tenant | null | undefined,
  requestedBy: CancellationActor,
  now = new Date(),
): CancellationEstimate {
  const windowHours = tenant?.settings.cancellationWindowHours ?? DEFAULT_WINDOW_HOURS;
  const upfrontPercent = tenant?.settings.upfrontPercent ?? DEFAULT_UPFRONT_PERCENT;
  const msLeft = new Date(appointment.startTime).getTime() - now.getTime();
  const withinWindow = requestedBy !== 'client' || msLeft >= windowHours * HOUR_MS;

  const advancePaid =
    appointment.paymentStatus === 'approved'
      ? Math.round(appointment.serviceSnapshot.price * upfrontPercent) / 100
      : 0;

  return {
    policy:
      requestedBy === 'client'
        ? withinWindow
          ? 'client_within_window'
          : 'client_outside_window'
        : 'tenant_cancelled',
    withinWindow,
    windowHours,
    advancePaid,
    refundAmount: withinWindow ? advancePaid : 0,
  };
}

/** Construye la cancelación como lo haría el back; solo se usa en modo mock. */
export function buildMockCancellation(
  estimate: CancellationEstimate,
  requestedBy: CancellationActor,
  reason: string | undefined,
  at = new Date(),
): Cancellation {
  return {
    by: requestedBy,
    reason,
    refundAmount: estimate.refundAmount,
    processingFee: 0,
    at: at.toISOString(),
  };
}
