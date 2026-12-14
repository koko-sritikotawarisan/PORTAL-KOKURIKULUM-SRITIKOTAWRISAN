// =====================================================================
// Edge Function: admin-users
// Pengurusan akaun (cipta akaun guru/ibu bapa, reset kata laluan, aktif/nyahaktif).
// SERVICE ROLE KEY hanya wujud di sini (pembolehubah persekitaran Supabase),
// TIDAK SEKALI-KALI di frontend.
// Deploy:  supabase functions deploy admin-users
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = ['admin', 'teacher', 'parent'] as const;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Kaedah tidak dibenarkan' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  // 1. Sahkan pemanggil = pentadbir aktif
  const authHeader = req.headers.get('Authorization') ?? '';
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
  const { data: { user }, error: userErr } = await userClient.auth.getUser();
  if (userErr || !user) return json({ error: 'Sesi tidak sah. Sila log masuk semula.' }, 401);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: me } = await admin.from('profiles').select('role, is_active').eq('id', user.id).single();
  if (!me || me.role !== 'admin' || !me.is_active) return json({ error: 'Akses pentadbir sahaja' }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: 'Body JSON tidak sah' }, 400); }
  const action = String(body.action ?? '');

  const audit = (act: string, record: string | null, details: Record<string, unknown>) =>
    admin.from('audit_logs').insert({ actor_id: user.id, actor_role: 'admin', action: act, table_name: 'auth.users', record_id: record, new_data: details });

  try {
    switch (action) {
      // -----------------------------------------------------------------
      case 'create_account': {
        const email = String(body.email ?? '').trim().toLowerCase();
        const fullName = String(body.full_name ?? '').trim();
        const role = String(body.role ?? '') as typeof ROLES[number];
        const password = body.password ? String(body.password) : null;
        const teacherId = body.teacher_id ? String(body.teacher_id) : null;
        const parentId = body.parent_id ? String(body.parent_id) : null;
        const redirectTo = body.redirect_to ? String(body.redirect_to) : undefined;

        if (!EMAIL_RE.test(email)) return json({ error: 'Emel tidak sah' }, 400);
        if (!ROLES.includes(role)) return json({ error: 'Peranan tidak sah' }, 400);
        if (password && password.length < 8) return json({ error: 'Kata laluan minimum 8 aksara' }, 400);
        if (role === 'teacher' && !teacherId) return json({ error: 'teacher_id diperlukan' }, 400);
        if (role === 'parent' && !parentId) return json({ error: 'parent_id diperlukan' }, 400);

        // Pastikan rekod sasaran wujud & belum dipautkan
        if (teacherId) {
          const { data: t } = await admin.from('teachers').select('id, profile_id').eq('id', teacherId).single();
          if (!t) return json({ error: 'Rekod guru tidak dijumpai' }, 404);
          if (t.profile_id) return json({ error: 'Guru ini sudah mempunyai akaun' }, 409);
        }
        if (parentId) {
          const { data: p } = await admin.from('parents').select('id, profile_id').eq('id', parentId).single();
          if (!p) return json({ error: 'Rekod ibu bapa tidak dijumpai' }, 404);
          if (p.profile_id) return json({ error: 'Ibu bapa ini sudah mempunyai akaun' }, 409);
        }

        let userId: string;
        let invited = false;
        if (password) {
          const { data, error } = await admin.auth.admin.createUser({
            email, password, email_confirm: true,
            app_metadata: { role }, user_metadata: { full_name: fullName },
          });
          if (error) return json({ error: error.message.includes('already') ? 'Emel sudah didaftarkan' : error.message }, 400);
          userId = data.user.id;
        } else {
          const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: { full_name: fullName }, redirectTo });
          if (error) return json({ error: error.message.includes('already') ? 'Emel sudah didaftarkan' : error.message }, 400);
          userId = data.user.id;
          invited = true;
          await admin.auth.admin.updateUserById(userId, { app_metadata: { role } });
        }

        // Profil dicipta oleh trigger; pastikan peranan & nama betul
        await admin.from('profiles').upsert({ id: userId, email, full_name: fullName, role, is_active: true });
        if (teacherId) await admin.from('teachers').update({ profile_id: userId, email }).eq('id', teacherId);
        if (parentId) await admin.from('parents').update({ profile_id: userId, email }).eq('id', parentId);

        await audit('cipta_akaun', userId, { email, role, invited });
        return json({ user_id: userId, invited });
      }

      // -----------------------------------------------------------------
      case 'send_reset': {
        const email = String(body.email ?? '').trim().toLowerCase();
        if (!EMAIL_RE.test(email)) return json({ error: 'Emel tidak sah' }, 400);
        const { error } = await userClient.auth.resetPasswordForEmail(email, { redirectTo: body.redirect_to ? String(body.redirect_to) : undefined });
        if (error) return json({ error: error.message }, 400);
        await audit('hantar_reset_kata_laluan', null, { email });
        return json({ ok: true });
      }

      // -----------------------------------------------------------------
      case 'set_password': {
        const uid = String(body.user_id ?? '');
        const pw = String(body.password ?? '');
        if (pw.length < 8) return json({ error: 'Kata laluan minimum 8 aksara' }, 400);
        const { error } = await admin.auth.admin.updateUserById(uid, { password: pw });
        if (error) return json({ error: error.message }, 400);
        await audit('tetap_kata_laluan_sementara', uid, {});
        return json({ ok: true });
      }

      // -----------------------------------------------------------------
      case 'set_active': {
        const uid = String(body.user_id ?? '');
        const active = Boolean(body.active);
        if (uid === user.id && !active) return json({ error: 'Anda tidak boleh menyahaktifkan akaun sendiri' }, 400);
        const { error } = await admin.auth.admin.updateUserById(uid, { ban_duration: active ? 'none' : '876000h' });
        if (error) return json({ error: error.message }, 400);
        await admin.from('profiles').update({ is_active: active }).eq('id', uid);
        await audit(active ? 'aktifkan_akaun' : 'nyahaktif_akaun', uid, {});
        return json({ ok: true });
      }

      default:
        return json({ error: 'Tindakan tidak dikenali' }, 400);
    }
  } catch (e) {
    return json({ error: (e as Error).message ?? 'Ralat pelayan' }, 500);
  }
});
