-- =====================================================================
-- ComprasTech — travas de custo da leitura de cupom fiscal (IA)
-- Rode depois do schema.sql e do admin.sql.
--   - limite por pessoa por dia e por mês
--   - limite do site inteiro por dia (protege contra muitas contas falsas)
--   - só quem confirmou o e-mail pode usar
--   - liga/desliga geral, editável pelo administrador
-- =====================================================================

create table public.cupom_config (
  id         int primary key default 1 check (id = 1),
  ativo      boolean not null default true,
  por_dia    int not null default 5   check (por_dia between 0 and 1000),
  por_mes    int not null default 40  check (por_mes between 0 and 10000),
  total_dia  int not null default 200 check (total_dia between 0 and 100000)
);
insert into public.cupom_config (id) values (1) on conflict do nothing;
alter table public.cupom_config enable row level security;
create policy "cupom_config: ver" on public.cupom_config for select to authenticated using (true);
create policy "cupom_config: admin edita" on public.cupom_config for update to authenticated
  using (public.e_admin()) with check (public.e_admin());

-- Cada leitura feita (conta mesmo se a foto não der certo, pra não abrir brecha)
create table public.cupom_leituras (
  id        bigserial primary key,
  user_id   uuid not null references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);
create index cupom_leituras_user_idx on public.cupom_leituras(user_id, criado_em);
create index cupom_leituras_dia_idx on public.cupom_leituras(criado_em);
alter table public.cupom_leituras enable row level security;
create policy "cupom_leituras: ver as suas" on public.cupom_leituras for select to authenticated
  using (user_id = auth.uid() or public.e_admin());

-- Quanto cada um já usou (hoje e no mês, no horário de Brasília)
create or replace function public.cupom_status() returns jsonb
language sql stable security definer set search_path = public, auth as $$
  with c as (select * from public.cupom_config where id = 1),
       hoje as (select (now() at time zone 'America/Sao_Paulo')::date d),
       u as (
         select count(*) filter (where (l.criado_em at time zone 'America/Sao_Paulo')::date = (select d from hoje)) dia,
                count(*) filter (where date_trunc('month', l.criado_em at time zone 'America/Sao_Paulo')
                                     = date_trunc('month', now() at time zone 'America/Sao_Paulo')) mes
         from public.cupom_leituras l where l.user_id = auth.uid()),
       g as (select count(*) dia from public.cupom_leituras l
             where (l.criado_em at time zone 'America/Sao_Paulo')::date = (select d from hoje))
  select jsonb_build_object(
    'ativo', c.ativo, 'admin', public.e_admin(),
    'confirmado', coalesce((select email_confirmed_at is not null from auth.users where id = auth.uid()), false),
    'usados_dia', u.dia, 'usados_mes', u.mes, 'por_dia', c.por_dia, 'por_mes', c.por_mes,
    'site_dia', g.dia, 'total_dia', c.total_dia,
    'restam_dia', case when public.e_admin() then greatest(c.total_dia - g.dia, 0)
                       else greatest(least(c.por_dia - u.dia, c.por_mes - u.mes, c.total_dia - g.dia), 0) end)
  from c, u, g;
$$;

-- Reserva uma leitura. O servidor chama isto ANTES de mandar a foto pra IA.
create or replace function public.cupom_reservar() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare s jsonb;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta pra ler cupons.'; end if;
  perform pg_advisory_xact_lock(hashtext('cupom_reservar'));  -- uma reserva de cada vez
  s := public.cupom_status();
  if not (s->>'ativo')::boolean then raise exception 'A leitura de cupom está desligada no momento.'; end if;
  if not (s->>'confirmado')::boolean then raise exception 'Confirme seu e-mail pra usar a leitura de cupom.'; end if;
  if (s->>'site_dia')::int >= (s->>'total_dia')::int then
    raise exception 'A leitura de cupom atingiu o limite de hoje. Tente amanhã.'; end if;
  if not (s->>'admin')::boolean then
    if (s->>'usados_dia')::int >= (s->>'por_dia')::int then
      raise exception 'Você já leu % cupons hoje, o máximo por dia. Amanhã libera de novo.', s->>'por_dia'; end if;
    if (s->>'usados_mes')::int >= (s->>'por_mes')::int then
      raise exception 'Você já leu % cupons este mês, o máximo por mês.', s->>'por_mes'; end if;
  end if;
  insert into public.cupom_leituras (user_id) values (auth.uid());
  return public.cupom_status();
end;
$$;

revoke execute on function public.cupom_status() from public, anon;
revoke execute on function public.cupom_reservar() from public, anon;
grant execute on function public.cupom_status() to authenticated;
grant execute on function public.cupom_reservar() to authenticated;
