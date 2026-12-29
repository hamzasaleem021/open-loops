import { createHandler } from './handler.ts';

// Deploy with verify_jwt enabled. Supabase Auth also validates the actual
// end-user in the handler. This function needs no service-role credential.
Deno.serve(createHandler({
  url: Deno.env.get('SUPABASE_URL') || '',
  publicKey: Deno.env.get('SUPABASE_ANON_KEY') || '',
  apiKey: Deno.env.get('TYPESAFE_API_KEY')?.trim() || '',
}));
