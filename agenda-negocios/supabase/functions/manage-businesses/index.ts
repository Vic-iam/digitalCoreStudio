import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type BusinessRow = {
  owner_id: string;
  [key: string]: unknown;
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authorization = request.headers.get("Authorization");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const adminUserId = Deno.env.get("ADMIN_USER_ID")?.trim();
    if (!authorization || !serviceRoleKey || !adminUserId) return json({ error: "Función no configurada" }, 500);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const sessionClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authorization } },
    });
    const { data: { user } } = await sessionClient.auth.getUser();
    if (!user || user.id !== adminUserId) return json({ error: "No tienes permiso para administrar negocios" }, 403);

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const body = await request.json().catch(() => ({}));
    if (body.action === "list") {
      const { data, error } = await admin.from("businesses").select("*").order("name");
      if (error) throw error;
      const businesses = await Promise.all((data as BusinessRow[] ?? []).map(async (business: BusinessRow) => {
        const { data: ownerData } = await admin.auth.admin.getUserById(business.owner_id);
        return { ...business, owner_email: ownerData.user?.email ?? "" };
      }));
      return json({ businesses });
    }

    const id = String(body.id ?? "");
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const businessType = String(body.businessType ?? "").trim();
    const currencyCode = String(body.currencyCode ?? "ARS").toUpperCase();
    const colors = [body.primaryColor, body.secondaryColor, body.backgroundColor, body.textColor, body.titleColor].map((value) => String(value ?? "").trim());
    const supportedCurrencies = ["ARS", "USD", "EUR", "MXN", "COP", "CLP", "PEN", "BRL", "UYU", "PYG"];
    if (!id || !name || !businessType || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !supportedCurrencies.includes(currencyCode) || colors.some((color) => !/^#[0-9a-f]{6}$/i.test(color))) {
      return json({ error: "Revisá nombre, correo, tipo, moneda y colores" }, 400);
    }

    const { data: currentBusiness, error: currentBusinessError } = await admin
      .from("businesses")
      .select("owner_id")
      .eq("id", id)
      .single();
    if (currentBusinessError) throw currentBusinessError;

    const { error: emailError } = await admin.auth.admin.updateUserById(currentBusiness.owner_id, {
      email,
      email_confirm: true,
    });
    if (emailError) return json({ error: emailError.message }, 400);

    const { data, error } = await admin.from("businesses").update({
      name,
      business_type: businessType,
      phone: String(body.phone ?? "").trim() || null,
      address: String(body.address ?? "").trim() || null,
      logo_url: String(body.logoUrl ?? "").trim() || null,
      currency_code: currencyCode,
      primary_color: colors[0],
      secondary_color: colors[1],
      background_color: colors[2],
      text_color: colors[3],
      title_color: colors[4],
    }).eq("id", id).select().single();
    if (error) throw error;
    return json({ business: data });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "No se pudo administrar el negocio" }, 500);
  }
});

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
