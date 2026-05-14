import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

// =====================================================
// Server-side Supabase client (for Server Components & API Routes)
// =====================================================
export function createServerSupabaseClient() {
  const cookieStore = cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return cookieStore.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          try {
            cookieStore.set({ name, value, ...options });
          } catch {
            // Ignore: cannot set cookies in Server Components
          }
        },
        remove(name: string, options: CookieOptions) {
          try {
            cookieStore.set({ name, value: '', ...options });
          } catch {
            // Ignore
          }
        },
      },
    }
  );
}

// =====================================================
// Admin client — bypasses RLS (server-side only, never expose to client)
// =====================================================
export function createAdminSupabaseClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}

// =====================================================
// Get current authenticated user (server-side)
// =====================================================
export async function getServerUser() {
  const supabase = createServerSupabaseClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
}

// =====================================================
// Get user profile from DB (server-side)
// =====================================================
export async function getServerProfile(userId: string) {
  const supabase = createAdminSupabaseClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error) return null;
  return data;
}

// =====================================================
// Log an audit action
// =====================================================
export async function logAuditAction({
  userId,
  action,
  resourceType,
  resourceId,
  ipAddress,
  deviceHash,
  metadata,
}: {
  userId?: string;
  action: string;
  resourceType?: string;
  resourceId?: string;
  ipAddress?: string;
  deviceHash?: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    const supabase = createAdminSupabaseClient();
    await supabase.from('audit_logs').insert({
      user_id: userId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      ip_address: ipAddress,
      device_hash: deviceHash,
      metadata: metadata ?? {},
    });
  } catch {
    // Audit logging failure should not break the app
    console.error('Audit log failed:', action);
  }
}
