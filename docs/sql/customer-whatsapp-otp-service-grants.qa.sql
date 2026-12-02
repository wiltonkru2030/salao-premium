-- As RPCs OTP são SECURITY INVOKER: somente o service_role precisa acessar as tabelas privadas.
grant usage on schema customer_access_private to service_role;
grant select,insert,update,delete on customer_access_private.whatsapp_otp to service_role;
grant select,insert on customer_access_private.whatsapp_verified to service_role;
revoke all on customer_access_private.whatsapp_otp,customer_access_private.whatsapp_verified from public,anon,authenticated;
