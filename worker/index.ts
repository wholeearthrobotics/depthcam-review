import { createRemoteJWKSet, jwtVerify } from "jose";
import { captureImages, type CaptureImage, type R2Capture } from "../src/r2-captures";

const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const segment = "[A-Za-z0-9][A-Za-z0-9._-]*";
const imageKey = new RegExp(`^(${segment})/(${segment})/(rgb\\.jpg|rgb\\.heic|depth\\.png|depth_color\\.png)$`);

async function isAuthorized(request: Request, env: Env) {
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token || !env.ACCESS_AUDIENCE || !env.ACCESS_ISSUER) return false;

  try {
    const keys = createRemoteJWKSet(new URL("/cdn-cgi/access/certs", env.ACCESS_ISSUER));
    await jwtVerify(token, keys, {
      issuer: env.ACCESS_ISSUER,
      audience: env.ACCESS_AUDIENCE,
      algorithms: ["RS256"],
      requiredClaims: ["sub", "exp"],
    });
    return true;
  } catch {
    return false;
  }
}

async function listCaptures(bucket: R2Bucket): Promise<R2Capture[]> {
  const captures = new Map<string, Pick<R2Capture, "device" | "capture"> & { rgb?: CaptureImage; depth?: CaptureImage }>();
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ cursor });
    for (const { key } of page.objects) {
      const match = imageKey.exec(key);
      if (!match) continue;
      const [, device, capture, filename] = match;
      const id = `${device}/${capture}`;
      const entry = captures.get(id) ?? { device, capture };
      if (filename === "rgb.jpg" || (filename === "rgb.heic" && !entry.rgb)) entry.rgb = filename;
      if (filename === "depth_color.png" || (filename === "depth.png" && !entry.depth)) entry.depth = filename;
      captures.set(id, entry);
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);

  return [...captures.values()]
    .flatMap(({ rgb, ...entry }) => rgb ? [{ ...entry, rgb }] : [])
    .sort((a, b) => b.capture.localeCompare(a.capture) || a.device.localeCompare(b.device));
}

export default {
  async fetch(request, env) {
    if (!await isAuthorized(request, env)) {
      return new Response("Sign in through Cloudflare Access.", { status: 401, headers: privateHeaders });
    }
    if (request.method !== "GET") {
      return new Response("Method not allowed.", { status: 405, headers: { ...privateHeaders, Allow: "GET" } });
    }

    const { pathname } = new URL(request.url);
    if (pathname === "/api/captures") {
      return Response.json(await listCaptures(env.CAPTURES), { headers: privateHeaders });
    }

    const prefix = "/api/images/";
    if (pathname.startsWith(prefix)) {
      const key = pathname.slice(prefix.length);
      const match = imageKey.exec(key);
      if (match) {
        const object = await env.CAPTURES.get(key);
        if (object) {
          return new Response(object.body, {
            headers: { ...privateHeaders, "Content-Type": captureImages[match[3] as CaptureImage] },
          });
        }
      }
    }
    return new Response("Not found.", { status: 404, headers: privateHeaders });
  },
} satisfies ExportedHandler<Env>;
