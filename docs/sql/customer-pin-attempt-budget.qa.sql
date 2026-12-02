-- Executar após o rascunho, na mesma transação QA; finalizar com ROLLBACK.
do $test$
declare
 a bytea:=decode(repeat('ab',32),'hex');
 d bytea:=decode(repeat('cd',32),'hex');
 o bytea:=decode(repeat('ef',32),'hex');
 i integer;
begin
 for i in 1..5 loop
  if not customer_access_private.reserve_attempt(a,d,o) then raise exception 'valid budget denied'; end if;
 end loop;
 if customer_access_private.reserve_attempt(a,d,o) then raise exception 'sixth attempt allowed'; end if;
 if customer_access_private.reserve_attempt(a,decode(repeat('01',32),'hex'),o) then raise exception 'account budget bypass'; end if;
 if customer_access_private.reserve_attempt(null,d,o) then raise exception 'invalid digest allowed'; end if;
 update customer_access_private.attempt_windows set window_started_at=statement_timestamp()-interval '16 minutes';
 if not customer_access_private.reserve_attempt(a,d,o) then raise exception 'expired window not reset'; end if;
 for i in 1..29 loop
  if not customer_access_private.reserve_attempt(decode(lpad(to_hex(i),64,'0'),'hex'),decode(lpad(to_hex(i+100),64,'0'),'hex'),o) then raise exception 'origin budget denied early'; end if;
 end loop;
 if customer_access_private.reserve_attempt(decode(repeat('02',32),'hex'),decode(repeat('03',32),'hex'),o) then raise exception 'origin budget bypass'; end if;
 if has_schema_privilege('anon','customer_access_private','USAGE') or has_schema_privilege('authenticated','customer_access_private','USAGE') then raise exception 'schema exposed'; end if;
 if has_function_privilege('anon','customer_access_private.reserve_attempt(bytea,bytea,bytea)','EXECUTE') or has_function_privilege('authenticated','customer_access_private.reserve_attempt(bytea,bytea,bytea)','EXECUTE') then raise exception 'function exposed'; end if;
end;
$test$;
