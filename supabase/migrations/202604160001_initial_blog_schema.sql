create extension if not exists "pgcrypto";

create table if not exists public.blogs (
  id text primary key default gen_random_uuid()::text,
  title text not null,
  title_hindi text,
  slug text not null unique,
  content text not null,
  excerpt text not null default '',
  cover_image text,
  category text not null default 'General',
  tags text[] not null default '{}',
  published boolean not null default false,
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reading_time integer not null default 1 check (reading_time > 0),
  likes integer not null default 0 check (likes >= 0),
  source_url text
);

create table if not exists public.comments (
  id text primary key default gen_random_uuid()::text,
  blog_id text not null references public.blogs(id) on delete cascade,
  author text not null check (char_length(trim(author)) > 0),
  content text not null check (char_length(trim(content)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_blogs_published_created_at
  on public.blogs (published, created_at desc);

create index if not exists idx_blogs_featured_created_at
  on public.blogs (featured, created_at desc);

create index if not exists idx_blogs_category_published_created_at
  on public.blogs (category, published, created_at desc);

create index if not exists idx_blogs_tags_gin
  on public.blogs using gin (tags);

create index if not exists idx_comments_blog_created_at
  on public.comments (blog_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists blogs_set_updated_at on public.blogs;
create trigger blogs_set_updated_at
before update on public.blogs
for each row
execute function public.set_updated_at();

alter table public.blogs enable row level security;
alter table public.comments enable row level security;

drop policy if exists blogs_read_published_or_service_role on public.blogs;
create policy blogs_read_published_or_service_role
on public.blogs
for select
using (published = true or auth.role() = 'service_role');

drop policy if exists blogs_write_service_role_only on public.blogs;
create policy blogs_write_service_role_only
on public.blogs
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

drop policy if exists comments_read_for_published_posts_or_service_role on public.comments;
create policy comments_read_for_published_posts_or_service_role
on public.comments
for select
using (
  auth.role() = 'service_role'
  or exists (
    select 1
    from public.blogs b
    where b.id = comments.blog_id
      and b.published = true
  )
);

drop policy if exists comments_create_for_published_posts on public.comments;
create policy comments_create_for_published_posts
on public.comments
for insert
with check (
  exists (
    select 1
    from public.blogs b
    where b.id = comments.blog_id
      and b.published = true
  )
);

drop policy if exists comments_write_service_role_only on public.comments;
create policy comments_write_service_role_only
on public.comments
for update
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

drop policy if exists comments_delete_service_role_only on public.comments;
create policy comments_delete_service_role_only
on public.comments
for delete
using (auth.role() = 'service_role');

create or replace function public.increment_blog_like(p_blog_id text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_likes integer;
begin
  update public.blogs
  set likes = likes + 1
  where id = p_blog_id
    and published = true
  returning likes into new_likes;

  return coalesce(new_likes, 0);
end;
$$;

revoke all on function public.increment_blog_like(text) from public;
grant execute on function public.increment_blog_like(text) to anon, authenticated;
