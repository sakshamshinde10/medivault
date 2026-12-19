-- Run once in the Supabase SQL editor. Stores searchable text chunks of each patient's documents.
create extension if not exists vector;

create table if not exists document_chunks (
  id          text primary key,
  patient_id  text not null,
  document_id text not null,
  doc_hash    text not null,
  content     text not null,
  embedding   vector(768) not null,
  created_at  timestamptz not null default now()
);

create index if not exists document_chunks_patient_idx on document_chunks (patient_id, document_id);

-- Only the API's service-role key may read or write. No policies = no access for anon keys.
alter table document_chunks enable row level security;

-- Nearest chunks for ONE patient. The patient filter is part of the query, never optional.
create or replace function match_chunks(
  query_embedding vector(768),
  match_patient   text,
  match_count     int default 6
)
returns table (id text, document_id text, content text, similarity float)
language sql stable as $$
  select c.id, c.document_id, c.content, 1 - (c.embedding <=> query_embedding) as similarity
  from document_chunks c
  where c.patient_id = match_patient
  order by c.embedding <=> query_embedding
  limit match_count;
$$;
