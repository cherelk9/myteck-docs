# MyTeck Image AI Worker

This folder contains the source for the separately deployed Cloudflare Worker used by MyTeck Docs Studio.

## Cloudflare bindings

- `AI`: Cloudflare Workers AI binding.
- `QUOTA`: Durable Object namespace bound to the `ImageQuota` class.
- `SUPABASE_URL`: public Supabase project URL.
- `SUPABASE_PUBLISHABLE_KEY`: public publishable key used only to validate the user's bearer token through Supabase Auth.

Do not add a Supabase service-role key or any private credential to this Worker.

## Security controls

- Exact origin allowlist.
- Supabase token validation before processing uploads.
- Four operations per user per minute (per Worker isolate), plus a global Durable Object daily quota.
- Maximum 5 MiB multipart request body and 4 MiB image file.
- MIME allowlist for JPEG, PNG, and WebP.
- 60 operations per day globally and 20 per user per day.
- Per-user quota identifiers are stored as SHA-256 hashes.
- No image persistence; generated image data is returned directly and responses are marked `no-store`.

## Deployment caution

The Durable Object namespace is already provisioned in Cloudflare. Preserve the existing `QUOTA` binding and `ImageQuota` class when uploading a new version. Do not create a replacement namespace or reset the Durable Object storage, because that would reset quota accounting.
