-- TEST-ONLY stand-in for the parts of Supabase that schema.sql depends on, so the schema and RLS
-- policies can be exercised on a plain PostgreSQL server. Do NOT run this on a real Supabase project.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

create schema storage;
create table storage.buckets (
  id text primary key, name text, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text, owner uuid
);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as
$$ select _parts[1:array_length(_parts, 1) - 1] from (select string_to_array(name, '/') as _parts) s $$;

create publication supabase_realtime;

grant usage on schema auth, storage to anon, authenticated;
grant execute on function auth.uid(), storage.foldername(text) to anon, authenticated;
grant select on storage.buckets to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;
