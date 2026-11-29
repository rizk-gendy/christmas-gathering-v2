import { getStore } from "@netlify/blobs";

export const config = { path: "/api/guests" };

// Fixed password for "Download list". Change it here (or set ADMIN_PASSWORD in Netlify).
const DOWNLOAD_PASSWORD = "Church2026Xmas";
const CATS = ["food", "sweets", "drinks", "supplies"];
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const owner = (req) => req.headers.get("x-owner") || "";
const view = (list, me) => list.map(({ owner: o, ...g }) => ({ ...g, mine: !!o && o === me }));

export default async (req) => {
  const store = getStore("christmas-guests");
  const list = (await store.get("list", { type: "json" })) || [];

  if (req.method === "GET") return json(view(list, owner(req)));

  const action = new URL(req.url).searchParams.get("action");
  if (req.method === "POST" && (action === "verify" || action === "clear")) {
    const body = await req.json().catch(() => ({}));
    const secret = process.env.ADMIN_PASSWORD || DOWNLOAD_PASSWORD;
    if (String(body.password || "") !== secret) {
      await new Promise((r) => setTimeout(r, 600)); // slow down guessing
      return json({ error: "Wrong password" }, 401);
    }
    if (action === "clear") await store.setJSON("list", []);
    return json({ ok: true });
  }

  if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const name = String(body.name || "").trim().slice(0, 60);
    const items = (Array.isArray(body.items) ? body.items : [])
      .map((i) => ({ cat: String(i?.cat), text: String(i?.text || "").trim().slice(0, 80) }))
      .filter((i) => CATS.includes(i.cat) && i.text)
      .slice(0, 20);
    const count = Math.min(20, Math.max(1, parseInt(body.count) || 1));
    const companions = String(body.companions || "").trim().slice(0, 100);
    if (!name) return json({ error: "Name required" }, 400);
    if (list.length >= 300) return json({ error: "List full" }, 400);
    list.push({ id: crypto.randomUUID(), name, count, companions, items, owner: owner(req) });
    await store.setJSON("list", list);
    return json(view(list, owner(req)));
  }

  if (req.method === "DELETE") {
    const id = new URL(req.url).searchParams.get("id");
    const me = owner(req);
    // only the browser that added an entry may delete it
    const next = list.filter((g) => !(g.id === id && me && g.owner === me));
    await store.setJSON("list", next);
    return json(view(next, me));
  }

  return json({ error: "Method not allowed" }, 405);
};
