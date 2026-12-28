-- Immutable document snapshots. Only the assigned active reviewer can decide.
create table public.writer_reviews (
 id uuid primary key default gen_random_uuid(),
 hospital_id uuid not null references public.hospitals(id) on delete cascade,
 author_id uuid not null default auth.uid() references auth.users(id),
 reviewer_id uuid not null references auth.users(id),
 title text not null check (length(trim(title)) between 1 and 150),
 body text not null check (length(trim(body)) between 1 and 30000),
 due_date date not null,
 created_at timestamptz not null default now(),
 decision text not null default 'pending' check (decision in ('pending','approved','returned')),
 decided_at timestamptz,
 check (author_id <> reviewer_id)
);
create index writer_reviews_month on public.writer_reviews(hospital_id,due_date);
alter table public.writer_reviews enable row level security;
revoke all on public.writer_reviews from anon,authenticated,public;
grant select,insert(hospital_id,reviewer_id,title,body,due_date),update(decision) on public.writer_reviews to authenticated;

create function public.writer_members(org uuid)
returns table(member_id uuid, member_email text)
language sql stable security definer set search_path = '' as $$
 select m.user_id, m.email::text from public.hospital_members m
 join public.hospitals h on h.id=m.hospital_id
 where m.hospital_id=org and h.status='active' and h.type in ('long_term_care','nursing','psychiatric')
 and m.status='active' and m.role in ('admin','manager') and m.user_id is not null
 and exists(select 1 from public.hospital_members me where me.hospital_id=org
   and me.user_id=auth.uid() and me.status='active' and me.role in ('admin','manager'))
$$;
revoke all on function public.writer_members(uuid) from public,anon;
grant execute on function public.writer_members(uuid) to authenticated;

create policy writer_read on public.writer_reviews for select to authenticated using (
 auth.uid() in (author_id,reviewer_id) and exists(select 1 from public.writer_members(hospital_id))
);
create policy writer_submit on public.writer_reviews for insert to authenticated with check (
 author_id=auth.uid() and decision='pending' and reviewer_id in (select member_id from public.writer_members(hospital_id))
);
create policy writer_decide on public.writer_reviews for update to authenticated using (
 reviewer_id=auth.uid() and decision='pending' and exists(select 1 from public.writer_members(hospital_id))
) with check (reviewer_id=auth.uid() and decision in ('approved','returned'));

create function public.writer_decision_time() returns trigger language plpgsql set search_path='' as $$
begin
 new.decided_at=now();
 return new;
end
$$;
create trigger writer_decided before update on public.writer_reviews for each row execute function public.writer_decision_time();
