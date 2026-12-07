-- =====================================================================
-- Lista de Compras — administração
-- Rode DEPOIS do schema.sql. Cria o papel de administrador:
--   - ver todos os usuários e os números do site
--   - bloquear, desbloquear e apagar contas
--   - ver e editar a lista de qualquer pessoa
-- Para tornar alguém administrador (no SQL Editor):
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'seu@email.com';
-- =====================================================================

create table public.admins (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);
alter table public.admins enable row level security;
create policy "admins: ver a si mesmo" on public.admins for select to authenticated
  using (user_id = auth.uid());

-- A pessoa logada é administradora?
create or replace function public.e_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke execute on function public.e_admin() from public, anon;
grant execute on function public.e_admin() to authenticated;

-- Regras: o administrador também vê e edita listas, membros e itens de todos.
drop policy "listas: ver" on public.listas;
create policy "listas: ver" on public.listas for select to authenticated
  using (dono = auth.uid() or public.e_membro(id) or public.e_admin());

drop policy "listas: editar" on public.listas;
create policy "listas: editar" on public.listas for update to authenticated
  using (dono = auth.uid() or public.e_admin())
  with check (dono = auth.uid() or public.e_admin());

drop policy "listas: apagar" on public.listas;
create policy "listas: apagar" on public.listas for delete to authenticated
  using (dono = auth.uid() or public.e_admin());

drop policy "membros: ver" on public.membros;
create policy "membros: ver" on public.membros for select to authenticated
  using (public.e_membro(lista_id) or public.e_admin());

drop policy "itens: membros" on public.itens;
create policy "itens: membros" on public.itens for all to authenticated
  using (public.e_membro(lista_id) or public.e_admin())
  with check (public.e_membro(lista_id) or public.e_admin());

-- Números do site
create or replace function public.admin_numeros() returns jsonb
language sql stable security definer set search_path = public, auth as $$
  select case when not public.e_admin() then null else jsonb_build_object(
    'usuarios',       (select count(*) from auth.users),
    'ativos_7d',      (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'bloqueados',     (select count(*) from auth.users where banned_until > now()),
    'listas',         (select count(*) from public.listas),
    'compartilhadas', (select count(*) from (select lista_id from public.membros group by lista_id having count(*) > 1) x),
    'itens',          (select count(*) from public.itens),
    'compras',        (select count(*) from public.compras),
    'gasto',          (select coalesce(sum(total), 0) from public.compras),
    'novos', (
      select coalesce(jsonb_agg(jsonb_build_object('dia', d::date, 'n', (
        select count(*) from auth.users u
        where (u.created_at at time zone 'America/Sao_Paulo')::date = d::date
      )) order by d), '[]'::jsonb)
      from generate_series(
        (now() at time zone 'America/Sao_Paulo')::date - 13,
        (now() at time zone 'America/Sao_Paulo')::date,
        interval '1 day') d
    )
  ) end;
$$;

-- Todos os usuários, com os números de cada um
create or replace function public.admin_usuarios()
returns table (id uuid, email text, nome text, criado_em timestamptz, ultimo_login timestamptz,
               bloqueado boolean, admin boolean, listas bigint, itens bigint, compras bigint, gasto numeric)
language sql stable security definer set search_path = public, auth as $$
  select u.id, u.email::text, coalesce(u.raw_user_meta_data ->> 'nome', '')::text,
         u.created_at, u.last_sign_in_at,
         coalesce(u.banned_until > now(), false),
         exists (select 1 from public.admins a where a.user_id = u.id),
         (select count(*) from public.listas l where l.dono = u.id),
         (select count(*) from public.itens i join public.listas l on l.id = i.lista_id where l.dono = u.id),
         (select count(*) from public.compras c where c.user_id = u.id),
         coalesce((select sum(c.total) from public.compras c where c.user_id = u.id), 0)
  from auth.users u
  where public.e_admin()
  order by u.created_at desc;
$$;

-- Todas as listas, com o dono
create or replace function public.admin_listas()
returns table (id uuid, nome text, codigo text, dono uuid, dono_nome text, dono_email text,
               membros bigint, itens bigint, criado_em timestamptz, icone text)
language sql stable security definer set search_path = public, auth as $$
  select l.id, l.nome, l.codigo, l.dono,
         coalesce(u.raw_user_meta_data ->> 'nome', '')::text, u.email::text,
         (select count(*) from public.membros m where m.lista_id = l.id),
         (select count(*) from public.itens i where i.lista_id = l.id),
         l.criado_em, l.icone
  from public.listas l
  left join auth.users u on u.id = l.dono
  where public.e_admin()
  order by l.criado_em desc;
$$;

-- Bloquear / desbloquear (quem está bloqueado não consegue mais entrar)
create or replace function public.admin_bloquear(p_user uuid, p_bloquear boolean) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.e_admin() then raise exception 'Só administradores podem fazer isso'; end if;
  if p_user = auth.uid() then raise exception 'Você não pode bloquear a sua própria conta'; end if;
  if exists (select 1 from public.admins where user_id = p_user) then
    raise exception 'Não dá pra bloquear outro administrador';
  end if;
  update auth.users
     set banned_until = case when p_bloquear then 'infinity'::timestamptz else null end
   where id = p_user;
  if p_bloquear then
    delete from auth.sessions where user_id = p_user;
  end if;
end;
$$;

-- Apagar a conta e tudo dela (listas, itens, frequentes, histórico)
create or replace function public.admin_apagar(p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.e_admin() then raise exception 'Só administradores podem fazer isso'; end if;
  if p_user = auth.uid() then raise exception 'Você não pode apagar a sua própria conta por aqui'; end if;
  if exists (select 1 from public.admins where user_id = p_user) then
    raise exception 'Não dá pra apagar outro administrador';
  end if;
  delete from auth.users where id = p_user;
end;
$$;

revoke execute on function public.admin_numeros()             from public, anon;
revoke execute on function public.admin_usuarios()            from public, anon;
revoke execute on function public.admin_listas()              from public, anon;
revoke execute on function public.admin_bloquear(uuid, boolean) from public, anon;
revoke execute on function public.admin_apagar(uuid)          from public, anon;
grant execute on function public.admin_numeros()              to authenticated;
grant execute on function public.admin_usuarios()             to authenticated;
grant execute on function public.admin_listas()               to authenticated;
grant execute on function public.admin_bloquear(uuid, boolean) to authenticated;
grant execute on function public.admin_apagar(uuid)           to authenticated;
