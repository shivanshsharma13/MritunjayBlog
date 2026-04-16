-- This migration keeps behavior aligned with the current app,
-- which previously used open Firestore rules.

drop policy if exists blogs_read_published_or_service_role on public.blogs;
drop policy if exists blogs_write_service_role_only on public.blogs;

create policy blogs_read_public
on public.blogs
for select
using (true);

create policy blogs_insert_public
on public.blogs
for insert
with check (true);

create policy blogs_update_public
on public.blogs
for update
using (true)
with check (true);

create policy blogs_delete_public
on public.blogs
for delete
using (true);

drop policy if exists comments_read_for_published_posts_or_service_role on public.comments;
drop policy if exists comments_create_for_published_posts on public.comments;
drop policy if exists comments_write_service_role_only on public.comments;
drop policy if exists comments_delete_service_role_only on public.comments;

create policy comments_read_public
on public.comments
for select
using (true);

create policy comments_insert_public
on public.comments
for insert
with check (true);

create policy comments_update_public
on public.comments
for update
using (true)
with check (true);

create policy comments_delete_public
on public.comments
for delete
using (true);
