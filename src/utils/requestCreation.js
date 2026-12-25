export function requestCreationPayload(form, idempotencyKey, turnstileToken) {
  return {
    request: { ...form, cityId: Number(form.cityId), units: Number(form.units) },
    idempotencyKey,
    turnstileToken,
  };
}
