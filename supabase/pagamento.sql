-- =====================================================================
-- ComprasTech — limite e forma de pagamento
-- Rode depois do schema.sql (e do admin.sql, se usar).
--   - "Meus cartões": formas de pagamento de cada pessoa, com limite mensal
--   - cada lista guarda a forma de pagamento e o limite da compra
--   - cada compra finalizada guarda com o que foi paga
-- =====================================================================

create table public.formas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome       text not null default '' check (char_length(nome) <= 40),
  tipo       text not null default 'outro'
             check (tipo in ('alimentacao','refeicao','credito','debito','pix','dinheiro','outro')),
  limite     numeric(10,2) not null default 0 check (limite >= 0),   -- limite mensal; 0 = sem limite
  criado_em  timestamptz not null default now()
);
create index formas_user_idx on public.formas(user_id);
alter table public.formas enable row level security;
create policy "formas: dono" on public.formas for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Pagamento e limite de cada lista (vale para todos que participam dela)
alter table public.listas
  add column if not exists pag_tipo text not null default ''
    check (pag_tipo in ('','alimentacao','refeicao','credito','debito','pix','dinheiro','outro')),
  add column if not exists pag_nome text not null default '' check (char_length(pag_nome) <= 40),
  add column if not exists limite   numeric(10,2) not null default 0 check (limite >= 0),
  add column if not exists forma_id uuid references public.formas(id) on delete set null;

-- Com o que cada compra foi paga
alter table public.compras
  add column if not exists pag_tipo text not null default '',
  add column if not exists pag_nome text not null default '',
  add column if not exists limite   numeric(10,2) not null default 0,
  add column if not exists forma_id uuid references public.formas(id) on delete set null;

-- Qualquer pessoa da lista pode escolher o pagamento e o limite
-- (renomear e apagar continuam só com o dono).
create or replace function public.definir_pagamento(
  p_lista uuid, p_tipo text, p_nome text, p_limite numeric, p_forma uuid
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.e_membro(p_lista) or public.e_admin()) then
    raise exception 'Você não participa desta lista';
  end if;
  if p_forma is not null and not exists (select 1 from public.formas where id = p_forma and user_id = auth.uid()) then
    p_forma := null;
  end if;
  update public.listas
     set pag_tipo = coalesce(p_tipo, ''),
         pag_nome = left(coalesce(p_nome, ''), 40),
         limite   = greatest(coalesce(p_limite, 0), 0),
         forma_id = p_forma
   where id = p_lista;
end;
$$;
revoke execute on function public.definir_pagamento(uuid, text, text, numeric, uuid) from public, anon;
grant execute on function public.definir_pagamento(uuid, text, text, numeric, uuid) to authenticated;

-- Quanto já foi gasto este mês com cada cartão da pessoa
create or replace function public.uso_do_mes()
returns table (forma_id uuid, gasto numeric)
language sql stable security definer set search_path = public as $$
  select c.forma_id, coalesce(sum(c.total), 0)
  from public.compras c
  join public.formas f on f.id = c.forma_id and f.user_id = auth.uid()
  where date_trunc('month', c.feita_em at time zone 'America/Sao_Paulo')
      = date_trunc('month', now() at time zone 'America/Sao_Paulo')
  group by c.forma_id;
$$;
revoke execute on function public.uso_do_mes() from public, anon;
grant execute on function public.uso_do_mes() to authenticated;
