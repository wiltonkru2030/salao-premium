-- Data de nascimento pertence exclusivamente ao perfil global da cliente.
alter table public.customer_profiles add column birth_date date;
alter table public.customer_profiles add constraint customer_profiles_birth_date_valid check (birth_date is null or (birth_date >= date '1900-01-01' and birth_date <= (now() at time zone 'UTC')::date));
grant insert(birth_date),update(birth_date) on public.customer_profiles to authenticated;
comment on column public.customer_profiles.birth_date is 'Data de nascimento informada pela titular. Não constitui prova de identidade nem é copiada ao salão automaticamente.';
