const ALLOWED_ORIGINS = new Set([
  "https://myteck-docs.cherel-ongouda.workers.dev",
  "http://localhost:3000",
  "http://127.0.0.1:3000"
]);

const MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
const MAX_REQUEST_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const DAILY_IMAGE_LIMIT = 60;
const USER_DAILY_IMAGE_LIMIT = 20;
const recentRequests = new Map();

export class ImageQuota {
  constructor(ctx) {
    this.ctx = ctx;
  }

  async fetch(request) {
    if (request.method !== "POST") {
      return Response.json({ allowed: false, reason: "method" }, { status: 405 });
    }

    const body = await request.json().catch(() => null);
    const userId = typeof body?.userId === "string" ? body.userId : "";
    if (!/^[0-9a-f-]{36}$/i.test(userId)) {
      return Response.json({ allowed: false, reason: "invalid-user" }, { status: 400 });
    }

    const day = new Date().toISOString().slice(0, 10);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(userId));
    const userHash = Array.from(new Uint8Array(digest))
      .map((value) => value.toString(16).padStart(2, "0"))
      .join("");

    const result = await this.ctx.storage.transaction(async (transaction) => {
      const globalKey = "images:" + day;
      const userKey = "images:user:" + userHash + ":" + day;
      const globalUsed = Number((await transaction.get(globalKey)) || 0);
      const userUsed = Number((await transaction.get(userKey)) || 0);

      if (userUsed >= USER_DAILY_IMAGE_LIMIT) {
        return { allowed: false, reason: "user", dailyLimit: USER_DAILY_IMAGE_LIMIT };
      }
      if (globalUsed >= DAILY_IMAGE_LIMIT) {
        return { allowed: false, reason: "global", dailyLimit: DAILY_IMAGE_LIMIT };
      }

      await transaction.put(globalKey, globalUsed + 1);
      await transaction.put(userKey, userUsed + 1);
      return {
        allowed: true,
        dailyLimit: DAILY_IMAGE_LIMIT,
        userDailyLimit: USER_DAILY_IMAGE_LIMIT,
        remaining: DAILY_IMAGE_LIMIT - globalUsed - 1,
        userRemaining: USER_DAILY_IMAGE_LIMIT - userUsed - 1
      };
    });

    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  }
}

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Vary": "Origin"
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
      ...(ALLOWED_ORIGINS.has(origin) ? cors(origin) : {})
    }
  });
}

function allowRequest(userId) {
  const now = Date.now();
  const recent = (recentRequests.get(userId) || []).filter((time) => now - time < 60_000);
  if (recent.length >= 4) return false;

  recent.push(now);
  recentRequests.set(userId, recent);

  if (recentRequests.size > 2000) {
    for (const [key, values] of recentRequests) {
      if (!values.length || now - values[values.length - 1] > 120_000) {
        recentRequests.delete(key);
      }
    }
  }
  return true;
}

async function readBoundedFormRequest(request) {
  const contentType = request.headers.get("Content-Type") || "";
  if (!/^multipart\/form-data\s*;\s*boundary=/i.test(contentType)) {
    throw { status: 415, message: "Format de formulaire non pris en charge." };
  }

  const contentLength = request.headers.get("Content-Length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) {
      throw { status: 400, message: "Taille de requête invalide." };
    }
    if (Number(contentLength) > MAX_REQUEST_BYTES) {
      throw { status: 413, message: "La requête dépasse la limite autorisée de 5 Mo." };
    }
  }

  if (!request.body) {
    throw { status: 400, message: "Formulaire manquant." };
  }

  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw { status: 413, message: "La requête dépasse la limite autorisée de 5 Mo." };
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error?.status) throw error;
    throw { status: 400, message: "Impossible de lire le formulaire." };
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const headers = new Headers(request.headers);
  headers.delete("Content-Length");
  return new Request(request.url, { method: "POST", headers, body: bytes });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") {
      if (!ALLOWED_ORIGINS.has(origin)) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: cors(origin) });
    }

    if (request.method !== "POST") {
      return json({ error: "Méthode non autorisée." }, 405, origin);
    }
    if (!ALLOWED_ORIGINS.has(origin)) {
      return json({ error: "Origine non autorisée." }, 403, origin);
    }

    const authorization = request.headers.get("Authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token || token.length > 8192) {
      return json({ error: "Connexion requise." }, 401, origin);
    }

    try {
      if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY || !env.AI || !env.QUOTA) {
        return json({ error: "Le service de génération est momentanément indisponible." }, 503, origin);
      }

      const authResponse = await fetch(env.SUPABASE_URL + "/auth/v1/user", {
        headers: {
          apikey: env.SUPABASE_PUBLISHABLE_KEY,
          Authorization: "Bearer " + token
        },
        signal: AbortSignal.timeout(5000)
      });

      if (!authResponse.ok) {
        return json({ error: "Session MyTeck Docs invalide. Reconnectez-vous." }, 401, origin);
      }

      const user = await authResponse.json();
      if (!user?.id) {
        return json({ error: "Utilisateur non authentifié." }, 401, origin);
      }

      if (!allowRequest(user.id)) {
        return json({
          error: "Limite temporaire atteinte : quatre générations ou retouches par minute. Réessayez dans un instant."
        }, 429, origin);
      }

      const boundedRequest = await readBoundedFormRequest(request);
      const form = await boundedRequest.formData();
      const prompt = String(form.get("prompt") || "").trim();
      const action = String(form.get("action") || "generate");
      const image = form.get("image");

      if (prompt.length < 5 || prompt.length > 1200) {
        return json({ error: "Décrivez le résultat souhaité en 5 à 1 200 caractères." }, 400, origin);
      }
      if (!["generate", "edit"].includes(action)) {
        return json({ error: "Action inconnue." }, 400, origin);
      }
      if (action === "edit" && !(image instanceof File)) {
        return json({ error: "Importez une image à retoucher." }, 400, origin);
      }
      if (image instanceof File) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(image.type)) {
          return json({ error: "Formats acceptés : JPG, PNG et WebP." }, 415, origin);
        }
        if (image.size > MAX_IMAGE_BYTES) {
          return json({ error: "L’image doit peser moins de 4 Mo après préparation." }, 413, origin);
        }
      }

      const quotaId = env.QUOTA.idFromName("global-image-quota");
      const quotaResponse = await env.QUOTA.get(quotaId).fetch("https://quota.internal/consume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id })
      });
      if (!quotaResponse.ok) {
        return json({ error: "Le contrôle du quota est momentanément indisponible." }, 503, origin);
      }

      const quota = await quotaResponse.json();
      if (!quota.allowed) {
        if (quota.reason === "user") {
          return json({
            error: "Tu as atteint ta limite personnelle de 20 créations ou retouches aujourd’hui. Réessaie demain."
          }, 429, origin);
        }
        return json({
          error: "Le quota gratuit quotidien de création d’images est atteint (60 opérations). Il sera renouvelé demain à 00 h UTC."
        }, 429, origin);
      }

      const aiForm = new FormData();
      aiForm.append("prompt", prompt);
      aiForm.append("width", "1024");
      aiForm.append("height", "1024");
      aiForm.append("guidance", "3.5");
      if (action === "edit" && image instanceof File) {
        aiForm.append(
          "input_image_0",
          image,
          "reference-image." + (image.type === "image/png" ? "png" : image.type === "image/webp" ? "webp" : "jpg")
        );
      }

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
      if (error && typeof error === "object" && "status" in error) {
        return json({ error: String(error.message || "Requête invalide.") }, Number(error.status) || 400, origin);
      }
      const message = error instanceof Error ? error.message : "";
      if (/capacity|quota|neuron|limit|429/i.test(message)) {
        return json({
          error: "Le quota gratuit quotidien de génération d’images est momentanément atteint. Il sera renouvelé automatiquement."
        }, 429, origin);
      }
      return json({ error: "Le service de génération d’images est momentanément indisponible. Réessayez." }, 502, origin);
    }
  }
};
