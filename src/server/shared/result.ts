export type ServiceErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFLICT"
  | "UNPROCESSABLE"
  | "RULE_RECIPIENT_CONFLICT"
  | "TRANSACTION_SUGGESTION_CONFLICT"
  | "INTERNAL_ERROR"
  | "SERVICE_UNAVAILABLE";

export type ServiceSuccess<T> = { ok: true; data: T };
export type ServiceFailure<E extends ServiceErrorCode = ServiceErrorCode> = {
  ok: false;
  error: E;
  details?: unknown;
};

export type ServiceResult<T, E extends ServiceErrorCode = ServiceErrorCode> =
  | ServiceSuccess<T>
  | ServiceFailure<E>;

export function ok<T>(data: T): ServiceSuccess<T> {
  return { ok: true, data };
}

export function fail<E extends ServiceErrorCode>(
  error: E,
  details?: unknown
): ServiceFailure<E> {
  return { ok: false, error, details };
}
