// =====================================================================
// Configuração do Supabase
// Pegue os dois valores em: Supabase > Project Settings > API
//   - Project URL        -> SUPABASE_URL
//   - anon public key    -> SUPABASE_ANON_KEY
// A chave "anon" pode ficar no site: quem protege os dados são as regras
// de segurança (RLS) do arquivo supabase/schema.sql.
//
// Enquanto estes valores não forem preenchidos, o site roda em
// "modo demonstração" e guarda tudo só no navegador.
// =====================================================================

export const SUPABASE_URL = 'https://wkgnktarmdazanmufuuw.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndrZ25rdGFybWRhemFubXVmdXV3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NDI0NDAsImV4cCI6MjExMjIxODQ0MH0.Hn4yQqcCivHgOGt21UaEHYO0PcG5ji19zfzo645AZP0';
