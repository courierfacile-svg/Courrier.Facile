-- COLLE DANS SUPABASE > SQL EDITOR > NEW QUERY > RUN

drop table if exists submissions;
drop table if exists profiles;

create table profiles (
  id uuid primary key,
  prenom text not null,
  nom text not null,
  email text,
  plan text default 'gratuit',
  created_at timestamp with time zone default now()
);

create table submissions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null,
  type text default 'photo',
  expediteur text,
  explication text,
  urgence text default 'normale',
  urgent boolean default false,
  ai_response text,
  validated_response text,
  status text default 'pending',
  client_name text,
  client_email text,
  image_url text,
  texte_libre text,
  admin_note text,
  created_at timestamp with time zone default now(),
  validated_at timestamp with time zone
);

alter table profiles disable row level security;
alter table submissions disable row level security;

create index on submissions(user_id, created_at desc);
create index on submissions(status);
