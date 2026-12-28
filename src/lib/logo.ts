import { supabaseUrl } from "@/lib/supabase/env";

export const logoUrl = (path: string | null) =>
  path ? `${supabaseUrl}/storage/v1/object/public/branding/${path}` : null;
