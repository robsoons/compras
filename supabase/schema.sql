-- =====================================================================
-- Lista de Compras — banco de dados
-- Como usar: no Supabase, abra "SQL Editor", cole este arquivo inteiro
-- e clique em "Run". Rode uma vez só, num projeto novo.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- TABELAS
-- ---------------------------------------------------------------------

-- Cada lista (Mercado, Farmácia, Churrasco...). "codigo" é o convite.
create table public.listas (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null check (char_length(nome) between 1 and 60),
  dono       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  codigo     text not null unique
             default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6)),
  icone      text not null default '' check (char_length(icone) <= 16),  -- '' = automático, pelo nome
  criado_em  timestamptz not null default now()
);

-- Quem participa de cada lista (o dono entra automaticamente).
create table public.membros (
  lista_id  uuid not null references public.listas(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  nome      text,
  papel     text not null default 'membro' check (papel in ('dono', 'membro')),
  entrou_em timestamptz not null default now(),
  primary key (lista_id, user_id)
);

-- Os itens de cada lista.
create table public.itens (
  id            uuid primary key default gen_random_uuid(),
  lista_id      uuid not null references public.listas(id) on delete cascade,
  nome          text not null check (char_length(nome) between 1 and 80),
  marca         text not null default '',
  categoria     text not null default 'Outros',
  qtd           integer not null default 1 check (qtd between 1 and 999),
  preco         numeric(10,2) not null default 0 check (preco >= 0),
  foto_url      text not null default '',
  pego          boolean not null default false,
  pego_em       timestamptz,
  pego_por_nome text not null default '',
  frequente_id  uuid,
  ordem         double precision not null default 0,
  criado_em     timestamptz not null default now()
);
create index itens_lista_idx on public.itens(lista_id);

-- Produtos que cada pessoa compra sempre (com foto, marca e último preço).
create table public.frequentes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome        text not null check (char_length(nome) between 1 and 80),
  marca       text not null default '',
  categoria   text not null default 'Outros',
  preco       numeric(10,2) not null default 0 check (preco >= 0),
  qtd_padrao  integer not null default 1 check (qtd_padrao between 1 and 999),
  foto_url    text not null default '',
  criado_em   timestamptz not null default now()
);
create index frequentes_user_idx on public.frequentes(user_id);

-- Histórico: cada compra finalizada, com o total e os itens.
create table public.compras (
  id         uuid primary key default gen_random_uuid(),
  lista_id   uuid references public.listas(id) on delete set null,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lista_nome text not null default '',
  total      numeric(12,2) not null default 0,
  qtd_itens  integer not null default 0,
  itens      jsonb not null default '[]'::jsonb,
  feita_em   timestamptz not null default now()
);
create index compras_user_idx on public.compras(user_id);
create index compras_lista_idx on public.compras(lista_id);

-- ---------------------------------------------------------------------
-- FUNÇÕES
-- ---------------------------------------------------------------------

-- Nome de quem está logado (o nome do cadastro, ou o e-mail).
create or replace function public.meu_nome() returns text
language sql stable set search_path = public as $$
  select coalesce(nullif(auth.jwt() -> 'user_metadata' ->> 'nome', ''), auth.jwt() ->> 'email');
$$;

-- A pessoa logada participa desta lista?
create or replace function public.e_membro(p_lista uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.membros where lista_id = p_lista and user_id = auth.uid()
  );
$$;

-- Quem cria a lista entra nela como dono.
create or replace function public.ao_criar_lista() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.membros (lista_id, user_id, nome, papel)
  values (new.id, new.dono, public.meu_nome(), 'dono')
  on conflict do nothing;
  return new;
end;
$$;

create trigger trg_ao_criar_lista
after insert on public.listas
for each row execute function public.ao_criar_lista();

-- Entrar numa lista de outra pessoa usando o código de convite.
create or replace function public.entrar_na_lista(p_codigo text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro';
  end if;
  select id into v_id from public.listas where codigo = upper(trim(p_codigo));
  if v_id is null then
    raise exception 'Código não encontrado';
  end if;
  insert into public.membros (lista_id, user_id, nome, papel)
  values (v_id, auth.uid(), public.meu_nome(), 'membro')
  on conflict do nothing;
  return v_id;
end;
$$;

revoke all on function public.entrar_na_lista(text) from public, anon;
grant execute on function public.entrar_na_lista(text) to authenticated;

-- As outras funções não ficam abertas pra quem não fez login.
revoke execute on function public.ao_criar_lista() from public, anon, authenticated;
revoke execute on function public.e_membro(uuid) from public, anon;
grant execute on function public.e_membro(uuid) to authenticated;
revoke execute on function public.meu_nome() from public, anon;
grant execute on function public.meu_nome() to authenticated;

-- Cria a lista "Mercado" no primeiro acesso, uma vez só, mesmo que o
-- site seja aberto em duas abas ao mesmo tempo.
create or replace function public.garantir_lista_inicial() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  perform pg_advisory_xact_lock(hashtext('lista_inicial:' || auth.uid()::text));
  if not exists (select 1 from public.membros where user_id = auth.uid()) then
    insert into public.listas (nome, dono) values ('Mercado', auth.uid());
  end if;
end;
$$;
revoke execute on function public.garantir_lista_inicial() from public, anon;
grant execute on function public.garantir_lista_inicial() to authenticated;

-- ---------------------------------------------------------------------
-- SEGURANÇA (RLS): cada pessoa só vê o que é dela ou o que compartilharam
-- ---------------------------------------------------------------------

alter table public.listas     enable row level security;
alter table public.membros    enable row level security;
alter table public.itens      enable row level security;
alter table public.frequentes enable row level security;
alter table public.compras    enable row level security;

create policy "listas: ver"    on public.listas for select to authenticated
  using (dono = auth.uid() or public.e_membro(id));
create policy "listas: criar"  on public.listas for insert to authenticated
  with check (dono = auth.uid());
create policy "listas: editar" on public.listas for update to authenticated
  using (dono = auth.uid()) with check (dono = auth.uid());
create policy "listas: apagar" on public.listas for delete to authenticated
  using (dono = auth.uid());

create policy "membros: ver"  on public.membros for select to authenticated
  using (public.e_membro(lista_id));
create policy "membros: sair" on public.membros for delete to authenticated
  using (
    (user_id = auth.uid() and papel <> 'dono')
    or exists (select 1 from public.listas l where l.id = lista_id and l.dono = auth.uid())
  );

create policy "itens: membros" on public.itens for all to authenticated
  using (public.e_membro(lista_id)) with check (public.e_membro(lista_id));

create policy "frequentes: dono" on public.frequentes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "compras: ver"    on public.compras for select to authenticated
  using (user_id = auth.uid() or public.e_membro(lista_id));
create policy "compras: criar"  on public.compras for insert to authenticated
  with check (user_id = auth.uid() and public.e_membro(lista_id));
create policy "compras: apagar" on public.compras for delete to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- TEMPO REAL: quem divide a lista vê os itens mudando na hora
-- ---------------------------------------------------------------------

alter table public.itens replica identity full;
alter publication supabase_realtime add table public.itens;

-- ---------------------------------------------------------------------
-- FOTOS: pasta pública "fotos"; cada pessoa só envia na própria pasta
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', true)
on conflict (id) do nothing;

create policy "fotos: enviar na própria pasta" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "fotos: apagar da própria pasta" on storage.objects
  for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
