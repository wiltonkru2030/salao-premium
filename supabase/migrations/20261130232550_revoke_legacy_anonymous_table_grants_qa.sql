-- Defesa em profundidade: visitantes consultam somente as RPCs públicas de vitrine.
-- Não altera grants de authenticated/service_role, RLS ou execução das RPCs.
do $migration$
declare t record;
begin
 for t in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and (has_table_privilege('anon',c.oid,'select,insert,update,delete,truncate,references,trigger'))
 loop
  execute format('revoke all privileges on table public.%I from anon',t.relname);
 end loop;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and has_table_privilege('anon',c.oid,'select,insert,update,delete,truncate,references,trigger')) then raise exception 'Ainda existem grants herdados para anon; revisar antes de publicar.';end if;
end $migration$;
