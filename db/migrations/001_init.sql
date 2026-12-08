-- Kasur Bar Association Online Poll: initial schema (PostgreSQL / Supabase)
create extension if not exists pgcrypto;

create table candidates (
  id uuid primary key default gen_random_uuid(),
  position text not null check (position in ('president','general_secretary')),
  candidate_name text not null,
  candidate_photo_path text,
  is_active boolean not null default true,
  unique (position, candidate_name)
);

create table voters (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  father_name text not null check (length(trim(father_name)) between 2 and 120),
  registration_number text not null,
  mobile_number text not null check (mobile_number ~ '^(\+92|0)3[0-9]{9}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  consent_at timestamptz not null,
  created_at timestamptz not null default now()
);
-- Case/whitespace-insensitive uniqueness of the registration number
create unique index voters_regno_uniq on voters (upper(trim(registration_number)));
create index voters_name_idx on voters (lower(full_name));
create index voters_mobile_idx on voters (mobile_number);

create table voter_photos (
  id uuid primary key default gen_random_uuid(),
  voter_id uuid not null unique references voters(id) on delete cascade,
  face_photo_path text not null,
  thumb_photo_path text not null,
  uploaded_at timestamptz not null default now()
);

create table votes (
  id uuid primary key default gen_random_uuid(),
  reference_no text not null unique,
  voter_id uuid not null unique references voters(id) on delete restrict, -- one vote per voter
  president_candidate_id uuid not null references candidates(id),
  general_secretary_candidate_id uuid not null references candidates(id),
  submitted_at timestamptz not null default now(),
  status text not null default 'submitted' check (status in ('submitted','voided'))
);
create index votes_pres_idx on votes (president_candidate_id) where status = 'submitted';
create index votes_gs_idx on votes (general_secretary_candidate_id) where status = 'submitted';
create index votes_submitted_idx on votes (submitted_at);

create table admins (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  password_hash text not null,               -- argon2id, written by the seed script only
  role text not null default 'super_admin' check (role in ('super_admin')),
  must_change_password boolean not null default true,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table poll_settings (
  id smallint primary key default 1 check (id = 1), -- single-row table
  voting_open boolean not null default false,
  voting_paused boolean not null default false,
  registration_enabled boolean not null default false,
  closed_at timestamptz,
  updated_at timestamptz not null default now()
);
insert into poll_settings (id) values (1);

create table audit_logs (
  id bigint generated always as identity primary key,
  admin_id uuid references admins(id),
  action text not null,
  details jsonb,
  ip inet,
  created_at timestamptz not null default now()
);

-- Votes must pair a president candidate with a GS candidate, in the right positions
create function check_vote_positions() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from candidates where id = new.president_candidate_id and position = 'president' and is_active)
  or not exists (select 1 from candidates where id = new.general_secretary_candidate_id and position = 'general_secretary' and is_active)
  then raise exception 'invalid candidate for position'; end if;
  return new;
end $$;
create trigger votes_positions before insert on votes
  for each row execute function check_vote_positions();

-- Audit logs are append-only
create function audit_immutable() returns trigger language plpgsql as $$
begin raise exception 'audit_logs is append-only'; end $$;
create trigger audit_no_change before update or delete on audit_logs
  for each row execute function audit_immutable();

-- Row Level Security: enabled with NO policies for anon/authenticated,
-- so browsers can never query these tables. Only the backend (service role) can.
alter table candidates     enable row level security;
alter table voters         enable row level security;
alter table voter_photos   enable row level security;
alter table votes          enable row level security;
alter table admins         enable row level security;
alter table poll_settings  enable row level security;
alter table audit_logs     enable row level security;
revoke all on all tables in schema public from anon, authenticated;

-- Candidates (photos configured later by admin)
insert into candidates (position, candidate_name) values
  ('president','Malik Riaz Ahmad Khan'),
  ('president','Ch Rehan Chopra Adv'),
  ('general_secretary','Malik Bilal Ahmad Khan'),
  ('general_secretary','Sardar Sohail');

-- Private storage bucket (Supabase). Not public; served only via signed URLs.
insert into storage.buckets (id, name, public) values ('voter-photos','voter-photos', false)
  on conflict (id) do update set public = false;
-- No storage.objects policies are created, so only the service role can read or write.
