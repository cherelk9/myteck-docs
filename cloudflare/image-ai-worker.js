const ALLOWED_ORIGINS = new Set([
  "https://myteck-docs.cherel-ongouda.workers.dev",
  "http://localhost:3000",
  "http://127.0.0.1:3000"
]);
const MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
const recentRequests = new Map();
const DAILY_IMAGE_LIMIT = 60;

export class ImageQuota {
  constructor(ctx) { this.ctx = ctx; }
  async fetch() {
    const day = new Date().toISOString().slice(0, 10);
    const allowed = await this.ctx.storage.transaction(async transaction => {
      const key = "images:" + day;
      const used = (await transaction.get(key)) || 0;
      if (used >= DAILY_IMAGE_LIMIT) return false;
      await transaction.put(key, used + 1);
      return true;
    });
    return Response.json({ allowed, dailyLimit: DAILY_IMAGE_LIMIT });
  }
}

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(origin) }
  });
}
function allowRequest(userId) {
  const now = Date.now();
  const recent = (recentRequests.get(userId) || []).filter(time => now - time < 60_000);
  if (recent.length >= 4) return false;
  recent.push(now);
  recentRequests.set(userId, recent);
  if (recentRequests.size > 2000) {
    for (const [key, values] of recentRequests) {
      if (!values.length || now - values[values.length - 1] > 120_000) recentRequests.delete(key);
    }
  }
  return true;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      if (!ALLOWED_ORIGINS.has(origin)) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    if (request.method !== "POST") return json({ error: "Méthode non autorisée." }, 405, origin);
    if (!ALLOWED_ORIGINS.has(origin)) return json({ error: "Origine non autorisée." }, 403, origin);

    const authorization = request.headers.get("Authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return json({ error: "Connexion requise." }, 401, origin);

    try {
      const authResponse = await fetch(env.SUPABASE_URL + "/auth/v1/user", {
        headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: "Bearer " + token }
      });
      if (!authResponse.ok) return json({ error: "Session MyTeck Docs invalide. Reconnectez-vous." }, 401, origin);
      const user = await authResponse.json();
      if (!user?.id) return json({ error: "Utilisateur non authentifié." }, 401, origin);
      if (!allowRequest(user.id)) return json({ error: "Limite temporaire atteinte : quatre générations ou retouches par minute. Réessayez dans un instant." }, 429, origin);
      const quotaId = env.QUOTA.idFromName("global-image-quota");
      const quotaResponse = await env.QUOTA.get(quotaId).fetch("https://quota.internal/consume", { method: "POST" });
      const quota = await quotaResponse.json();
      if (!quota.allowed) return json({ error: "Le quota gratuit quotidien de création d’images est atteint (60 opérations). Il sera renouvelé demain à 00 h UTC." }, 429, origin);

      const form = await request.formData();
      const prompt = String(form.get("prompt") || "").trim();
      const action = String(form.get("action") || "generate");
      const image = form.get("image");
      if (prompt.length < 5 || prompt.length > 1200) return json({ error: "Décrivez le résultat souhaité en 5 à 1 200 caractères." }, 400, origin);
      if (!["generate", "edit"].includes(action)) return json({ error: "Action inconnue." }, 400, origin);
      if (action === "edit" && !(image instanceof File)) return json({ error: "Importez une image à retoucher." }, 400, origin);
      if (image instanceof File) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(image.type)) return json({ error: "Formats acceptés : JPG, PNG et WebP." }, 415, origin);
        if (image.size > 4 * 1024 * 1024) return json({ error: "L’image doit peser moins de 4 Mo après préparation." }, 413, origin);
      }

      const aiForm = new FormData();
      aiForm.append("prompt", prompt);
      aiForm.append("width", "1024");
      aiForm.append("height", "1024");
      aiForm.append("guidance", "3.5");
      if (action === "edit" && image instanceof File) aiForm.append("input_image_0", image, "reference-image." + (image.type === "image/png" ? "png" : image.type === "image/webp" ? "webp" : "jpg"));

      const serialized = new Response(aiForm);
      const contentType = serialized.headers.get("content-type");
      const result = await env.AI.run(MODEL, {
        multipart: { body: serialized.body, contentType }
      });
      if (!result?.image || typeof result.image !== "string") {
        return json({ error: "Le modèle n’a pas retourné d’image. Réessayez dans quelques instants." }, 502, origin);
      }
      return json({ image: result.image, mimeType: "image/png", model: "FLUX.2 Klein 4B" }, 200, origin);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (/capacity|quota|neuron|limit|429/i.test(message)) {
        return json({ error: "Le quota gratuit quotidien de génération d’images est momentanément atteint. Il sera renouvelé automatiquement." }, 429, origin);
      }
      return json({ error: "Le service de génération d’images est momentanément indisponible. Réessayez." }, 502, origin);
    }
  }
};
