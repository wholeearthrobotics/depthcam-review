import type { R2Capture } from "./r2-captures";

export type Photo = File | { name: string; url: string };
export type Capture = { id: string; label: string; rgb: Photo; depth?: Photo; device?: string };
export type Batch = { id: string; name: string; captures: Capture[]; source: "r2" | "folder" | "demo" };
export type Decision = { status: "accepted" | "rejected"; note: string };
export type Status = Decision["status"] | "pending";

type CaptureFiles = { rgb?: File; depth?: File; depthColor?: File };

export async function loadR2Batch(): Promise<Batch> {
  const response = await fetch("/api/captures");
  if (response.status === 401 || response.status === 403) throw new Error("Sign in through Cloudflare Access to open the R2 list.");
  if (!response.ok) throw new Error("The R2 capture list could not be loaded.");
  const rows: R2Capture[] = await response.json();
  const captures = rows.map(({ device, capture, rgb, depth }) => {
    const id = `${device}/${capture}`;
    const path = `/api/images/${id}/`;
    return {
      id,
      label: capture,
      device,
      rgb: { name: rgb, url: path + rgb },
      depth: depth ? { name: depth, url: path + depth } : undefined,
    };
  });
  return { id: "r2-captures", name: "DepthCam captures", captures, source: "r2" };
}

export async function openBatch(files: File[]): Promise<Batch> {
  const captures = new Map<string, CaptureFiles>();
  const name = files[0]?.webkitRelativePath.split("/")[0] || "Selected photos";

  for (const file of files) {
    const [filename, ...parents] = (file.webkitRelativePath || file.name).split("/").reverse();
    const extension = filename.match(/\.(jpe?g|png|webp)$/i)?.[0];
    if (!extension || !file.size) continue;
    const stem = filename.slice(0, -extension.length);
    const group = parents.reverse().slice(1);
    const preview = stem.match(/^(.+)-(rgb|depth)$/i);
    let id: string;
    let role: keyof CaptureFiles = "rgb";

    if (preview) {
      id = [...group, preview[1]].join("/");
      if (preview[2].toLowerCase() === "depth") role = "depthColor";
    } else if (group.length && /^(rgb|depth|depth_color)$/i.test(stem)) {
      id = group.join("/");
      if (stem.toLowerCase() === "depth") role = "depth";
      if (stem.toLowerCase() === "depth_color") role = "depthColor";
    } else {
      if (/^(depth|depth_color|confidence|frame|thumbnail)$/i.test(stem)) continue;
      id = [...group, filename].join("/");
    }

    const entry = captures.get(id) ?? {};
    entry[role] ??= file;
    captures.set(id, entry);
  }

  const usable = [...captures].flatMap(([id, { rgb, depth, depthColor }]) =>
    rgb ? [{ id, label: id, rgb, depth: depthColor ?? depth }] : [],
  ).sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
  if (!usable.length) throw new Error("No color photos found. Open a folder with JPEG, PNG, or WebP images.");

  const fingerprint = JSON.stringify(usable.map(({ id, rgb }) => [id, rgb.size, rgb.lastModified]));
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(fingerprint));
  const id = [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return { id, name, captures: usable, source: "folder" };
}

export function demoBatch(): Batch {
  const colors = ["#f29440", "#f2b64c", "#db782c", "#f9a843", "#e98b48"];
  const captures = colors.map((color, index) => {
    const center = 255 + index * 20;
    const photo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 440">
      <rect width="640" height="440" fill="#193b30"/>
      <path d="M83 90q200 45 ${center - 83} 150" fill="none" stroke="#b0ca85" stroke-width="13"/>
      <path d="M${center - 30} 152q-97-13-93-69 77-39 93 69m9 1q27-76 117-59-22 63-117 59" fill="#719e5f"/>
      <circle cx="${center}" cy="242" r="88" fill="${color}"/><circle cx="${center + 82}" cy="292" r="45" fill="#c77834"/>
      <text x="32" y="406" fill="#d9ecad" font-family="sans-serif" font-size="18">ILLUSTRATED SAMPLE ${index + 1}</text>
    </svg>`;
    const depth = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 440">
      <rect width="640" height="440" fill="#171d37"/>
      <g fill="none" stroke-width="9">
        <circle cx="${center}" cy="242" r="102" stroke="#3e5480"/><circle cx="${center}" cy="242" r="79" stroke="#5087a8"/>
        <circle cx="${center}" cy="242" r="54" stroke="#71b7ad"/><circle cx="${center}" cy="242" r="29" stroke="#bad691"/>
      </g>
      <text x="32" y="406" fill="#d6e0f0" font-family="sans-serif" font-size="18">ILLUSTRATED DEPTH</text>
    </svg>`;
    const id = `demo-${String(index + 1).padStart(2, "0")}`;
    return {
      id,
      label: id,
      rgb: new File([photo], `${id}-rgb.svg`, { type: "image/svg+xml" }),
      depth: new File([depth], `${id}-depth.svg`, { type: "image/svg+xml" }),
    };
  });
  return { id: "illustrated-demo", name: "Sample capture batch", captures, source: "demo" };
}

export function reviewCSV(batch: Batch, decisions: Map<string, Decision>) {
  const rows = [["Capture", "Color file", "Depth available", "Decision", "Notes"]];
  for (const capture of batch.captures) {
    const review = decisions.get(capture.id);
    rows.push([capture.id, capture.rgb.name, capture.depth ? "yes" : "no", review?.status ?? "pending", review?.note ?? ""]);
  }
  return rows.map((row) => row.map((value) => {
    const safe = /^\s*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  }).join(",")).join("\r\n");
}
