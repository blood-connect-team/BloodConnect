-- The verified request service uses the invoker city-validation trigger.
-- City reference data is already public; the service only needs read access.
grant select on public.cities to service_role;
