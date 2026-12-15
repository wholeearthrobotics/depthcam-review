import "./style.css";
import { demoBatch, openBatch, reviewCSV, type Batch, type Capture, type Decision, type Status } from "./batch";

function byId<T extends HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}

const folder = byId<HTMLInputElement>("folder");
const message = byId("message");
const workspace = byId("workspace");
const heading = byId("batch-name");
const filter = byId<HTMLSelectElement>("filter");
const queue = byId<HTMLOListElement>("capture-list");
const viewer = byId("viewer");
const rgb = byId<HTMLImageElement>("rgb");
const depth = byId<HTMLImageElement>("depth");
const previous = byId<HTMLButtonElement>("previous");
const next = byId<HTMLButtonElement>("next");
const note = byId<HTMLTextAreaElement>("note");
const noteError = byId("note-error");
const clear = byId<HTMLButtonElement>("clear");

let batch: Batch | null = null;
let selected: Capture | null = null;
let decisions = new Map<string, Decision>();
let openedFiles = new Map<File, string>();
let importAttempt = 0;
let canPersist = true;

const labels: Record<Status, string> = { pending: "Pending", accepted: "Accepted", rejected: "Rejected" };
const storageKey = () => `depthcam-review:v1:${batch?.id}`;
const status = (capture: Capture): Status => decisions.get(capture.id)?.status ?? "pending";

function readDecisions() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey()) ?? "{}");
    const saved = new Map<string, Decision>();
    for (const capture of batch?.captures ?? []) {
      const item = Object.hasOwn(value, capture.id) ? value[capture.id] : null;
      if (item && (item.status === "accepted" || item.status === "rejected") && typeof item.note === "string") {
        saved.set(capture.id, item);
      }
    }
    return saved;
  } catch {
    return null;
  }
}

function viewBatch(nextBatch: Batch) {
  for (const url of openedFiles.values()) URL.revokeObjectURL(url);
  openedFiles = new Map();
  batch = nextBatch;
  const saved = readDecisions();
  canPersist = saved !== null;
  decisions = saved ?? new Map();
  filter.value = "all";
  selected = batch.captures.find((capture) => !decisions.has(capture.id)) ?? batch.captures[0];
  document.getElementById("welcome")!.hidden = true;
  workspace.hidden = false;
  heading.textContent = batch.name;
  byId("demo-label").hidden = !batch.demo;
  message.textContent = saved ? "" : "Browser storage is unavailable. Export your review before you close this tab.";
  render();
  heading.focus();
}

function visibleCaptures() {
  return batch?.captures.filter((capture) => filter.value === "all" || filter.value === status(capture)) ?? [];
}

function render() {
  if (!batch) return;
  const totals = { pending: 0, accepted: 0, rejected: 0 };
  for (const capture of batch.captures) totals[status(capture)]++;
  byId("total").textContent = String(batch.captures.length);
  for (const key of Object.keys(totals) as Status[]) byId(`${key}-total`).textContent = String(totals[key]);

  const visible = visibleCaptures();
  const rows = visible.map((capture) => {
    const row = document.createElement("li");
    const button = document.createElement("button");
    const label = document.createElement("span");
    const marker = document.createElement("span");
    const captureStatus = status(capture);
    button.type = "button";
    button.title = capture.id;
    button.setAttribute("aria-current", String(capture === selected));
    label.className = "queue-name";
    label.textContent = capture.id;
    marker.className = "queue-status";
    marker.dataset.status = captureStatus;
    marker.textContent = labels[captureStatus];
    button.append(label, marker);
    button.addEventListener("click", () => {
      select(capture);
      queue.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus({ preventScroll: true });
    });
    row.append(button);
    return row;
  });
  queue.replaceChildren(...rows);
  byId("empty-queue").hidden = visible.length > 0;

  viewer.hidden = !selected;
  if (!selected) return;
  const index = visible.indexOf(selected);
  previous.disabled = index <= 0;
  next.disabled = index < 0 || index === visible.length - 1;
  byId("capture-position").textContent = `CAPTURE ${batch.captures.indexOf(selected) + 1} OF ${batch.captures.length}`;
  byId("capture-name").textContent = selected.id;
  const badge = byId("capture-status");
  badge.textContent = labels[status(selected)];
  badge.dataset.status = status(selected);
  note.value = decisions.get(selected.id)?.note ?? "";
  noteError.hidden = true;
  note.removeAttribute("aria-invalid");
  clear.disabled = !decisions.has(selected.id);

  const original = showImage(rgb, "rgb-missing", selected.rgb, "Could not open this photo.");
  byId<HTMLAnchorElement>("full-size").href = original ?? "";
  showImage(depth, "depth-missing", selected.depth, "No depth map in this capture.");
}

function showImage(image: HTMLImageElement, missingId: string, file: File | undefined, missingText: string) {
  const missing = byId(missingId);
  image.hidden = !file;
  missing.hidden = !!file;
  missing.textContent = missingText;
  if (!file) {
    image.removeAttribute("src");
    return;
  }
  const url = openedFiles.get(file) ?? URL.createObjectURL(file);
  openedFiles.set(file, url);
  image.onerror = () => {
    image.hidden = true;
    missing.textContent = "Could not open this image.";
    missing.hidden = false;
  };
  image.src = url;
  return url;
}

function select(capture: Capture | null) {
  selected = capture;
  render();
  const active = queue.querySelector<HTMLElement>('[aria-current="true"]');
  if (active) {
    const row = active.getBoundingClientRect();
    const list = queue.getBoundingClientRect();
    if (row.top < list.top) queue.scrollTop += row.top - list.top;
    if (row.bottom > list.bottom) queue.scrollTop += row.bottom - list.bottom;
  }
}

function move(offset: number) {
  const visible = visibleCaptures();
  const index = selected ? visible.indexOf(selected) : -1;
  const capture = visible[index + offset];
  if (index >= 0 && capture) select(capture);
}

function decide(result: Decision["status"] | null) {
  if (!batch || !selected) return;
  const text = note.value.trim();
  if (result === "rejected" && !text) {
    noteError.hidden = false;
    note.setAttribute("aria-invalid", "true");
    note.focus();
    return;
  }

  if (canPersist) decisions = readDecisions() ?? decisions;
  if (result) decisions.set(selected.id, { status: result, note: text });
  else decisions.delete(selected.id);
  if (canPersist) {
    try {
      localStorage.setItem(storageKey(), JSON.stringify(Object.fromEntries(decisions)));
    } catch {
      canPersist = false;
    }
  }
  message.textContent = result ? `${selected.id}: ${labels[result].toLowerCase()}.` : `${selected.id}: decision cleared.`;
  if (!canPersist) message.textContent += " Could not save to browser storage. Export before closing this tab.";

  const index = batch.captures.indexOf(selected);
  const visible = visibleCaptures();
  const later = batch.captures.slice(index + 1).find((capture) => visible.includes(capture));
  if (result && later) select(later);
  else select(visible.includes(selected) ? selected : visible[0] ?? null);
  if (!selected) filter.focus();
}

for (const id of ["open-folder", "choose-folder"]) byId(id).addEventListener("click", () => folder.click());
byId("open-demo").addEventListener("click", () => {
  importAttempt++;
  viewBatch(demoBatch());
});
folder.addEventListener("change", async () => {
  const files = Array.from(folder.files ?? []);
  folder.value = "";
  if (!files.length) return;
  const attempt = ++importAttempt;
  message.textContent = "Reading capture folder…";
  try {
    const imported = await openBatch(files);
    if (attempt === importAttempt) viewBatch(imported);
  } catch (error) {
    if (attempt === importAttempt) message.textContent = error instanceof Error ? error.message : "Could not open the folder.";
  }
});
filter.addEventListener("change", () => {
  const visible = visibleCaptures();
  select(selected && visible.includes(selected) ? selected : visible[0] ?? null);
});
previous.addEventListener("click", () => move(-1));
next.addEventListener("click", () => move(1));
byId("accept").addEventListener("click", () => decide("accepted"));
byId("reject").addEventListener("click", () => decide("rejected"));
clear.addEventListener("click", () => decide(null));
note.addEventListener("input", () => {
  noteError.hidden = true;
  note.removeAttribute("aria-invalid");
});
byId("export").addEventListener("click", () => {
  if (!batch) return;
  const url = URL.createObjectURL(new Blob(["\uFEFF", reviewCSV(batch, decisions)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${batch.name.replace(/[\\/:*?"<>|]/g, "-")}-review.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
window.addEventListener("storage", (event) => {
  if (!batch || !canPersist || event.key !== storageKey()) return;
  const saved = readDecisions();
  if (!saved) return;
  decisions = saved;
  const visible = visibleCaptures();
  select(selected && visible.includes(selected) ? selected : visible[0] ?? null);
});
document.addEventListener("keydown", (event) => {
  if (!selected || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  if (!(event.target instanceof HTMLElement) || !viewer.contains(event.target)) return;
  if (event.target.closest("input, select, textarea, [contenteditable]")) return;
  switch (event.key.toLowerCase()) {
    case "arrowleft": event.preventDefault(); move(-1); break;
    case "arrowright": event.preventDefault(); move(1); break;
    case "a": event.preventDefault(); decide("accepted"); break;
    case "r": event.preventDefault(); decide("rejected"); break;
  }
});
