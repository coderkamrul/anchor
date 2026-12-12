import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 10 * 60 * 1000;
const queryCache = new Map();

function getCached(key) {
  const entry = queryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL_MS) {
    queryCache.delete(key);
    return null;
  }
  return entry.images;
}

function setCached(key, images) {
  if (queryCache.size > 200) {
    const firstKey = queryCache.keys().next().value;
    if (firstKey) queryCache.delete(firstKey);
  }
  queryCache.set(key, { ts: Date.now(), images });
}

function isSafeImageUrl(url) {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  // Avoid SVG/HTML/tiny icon endpoints
  if (/\.(svg|gif|ico)(\?|$)/i.test(trimmed)) return false;
  return true;
}

async function searchPexels(query, count, orientation) {
  const apiKey = process.env.PEXELS_API_KEY;
  if (!apiKey) return [];
  const params = new URLSearchParams({
    query,
    per_page: String(Math.min(10, Math.max(1, count))),
  });
  if (orientation && ["landscape", "portrait", "square"].includes(orientation)) {
    params.set("orientation", orientation);
  }
  const res = await fetch(`https://api.pexels.com/v1/search?${params.toString()}`, {
    headers: { Authorization: apiKey },
    signal: typeof AbortSignal?.timeout === "function" ? AbortSignal.timeout(8000) : undefined,
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => null);
  return (data?.photos || [])
    .map((p) => ({
      url: p?.src?.large2x || p?.src?.large || p?.src?.medium || "",
      width: Number(p?.width) || 0,
      height: Number(p?.height) || 0,
      alt: p?.alt || query,
      source: "pexels",
    }))
    .filter((img) => isSafeImageUrl(img.url));
}

async function searchUnsplash(query, count, orientation) {
  const apiKey = process.env.UNSPLASH_ACCESS_KEY;
  if (!apiKey) return [];
  const params = new URLSearchParams({
    query,
    per_page: String(Math.min(10, Math.max(1, count))),
  });
  if (orientation && ["landscape", "portrait", "squarish"].includes(orientation)) {
    params.set("orientation", orientation);
  } else if (orientation === "square") {
    params.set("orientation", "squarish");
  }
  const res = await fetch(`https://api.unsplash.com/search/photos?${params.toString()}`, {
    headers: { Authorization: `Client-ID ${apiKey}` },
    signal: typeof AbortSignal?.timeout === "function" ? AbortSignal.timeout(8000) : undefined,
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => null);
  return (data?.results || [])
    .map((p) => ({
      url: p?.urls?.regular || p?.urls?.full || p?.urls?.small || "",
      width: Number(p?.width) || 0,
      height: Number(p?.height) || 0,
      alt: p?.alt_description || p?.description || query,
      source: "unsplash",
    }))
    .filter((img) => isSafeImageUrl(img.url));
}

async function searchOpenverse(query, count, orientation) {
  const params = new URLSearchParams({
    q: query,
    page_size: String(Math.min(10, Math.max(4, count * 2))),
    mature: "false",
    format: "json",
    category: "photograph",
  });
  if (orientation === "landscape") params.set("aspect_ratio", "wide");
  else if (orientation === "portrait") params.set("aspect_ratio", "tall");
  else if (orientation === "square") params.set("aspect_ratio", "square");

  const res = await fetch(`https://api.openverse.org/v1/images/?${params.toString()}`, {
    headers: {
      "User-Agent": "AnchorDesignTool/1.0 (+https://anchor.diory.com)",
      Accept: "application/json",
    },
    signal: typeof AbortSignal?.timeout === "function" ? AbortSignal.timeout(9000) : undefined,
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => null);
  const results = Array.isArray(data?.results) ? data.results : [];
  return results
    .filter((r) => isSafeImageUrl(r?.url) && (!r.filetype || /^(jpe?g|png|webp)$/i.test(r.filetype)))
    .filter((r) => {
      const w = Number(r.width) || 0;
      const h = Number(r.height) || 0;
      return w === 0 || h === 0 || (w >= 400 && h >= 250);
    })
    .map((r) => ({
      url: r.url,
      width: Number(r.width) || 0,
      height: Number(r.height) || 0,
      alt: r.title || query,
      source: "openverse",
    }))
    .slice(0, count);
}

async function searchWikimedia(query, count) {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrnamespace: "6",
    gsrsearch: `${query} filetype:bitmap`,
    gsrlimit: String(Math.min(12, Math.max(6, count * 2))),
    prop: "imageinfo",
    iiprop: "url|size|mime",
    iiurlwidth: "1200",
  });
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
    headers: {
      "User-Agent": "AnchorDesignTool/1.0 (+https://anchor.diory.com)",
      Accept: "application/json",
    },
    signal: typeof AbortSignal?.timeout === "function" ? AbortSignal.timeout(8000) : undefined,
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => null);
  const pages = Object.values(data?.query?.pages || {});
  return pages
    .map((p) => {
      const info = p?.imageinfo?.[0];
      if (!info) return null;
      if (!/^image\/(jpeg|png|webp)$/i.test(info.mime || "")) return null;
      const url = info.thumburl || info.url || "";
      const width = Number(info.thumbwidth || info.width) || 0;
      const height = Number(info.thumbheight || info.height) || 0;
      if (!isSafeImageUrl(url) || (width && width < 400)) return null;
      return {
        url,
        width,
        height,
        alt: String(p.title || query).replace(/^File:/i, "").replace(/\.[^.]+$/, ""),
        source: "wikimedia",
      };
    })
    .filter(Boolean)
    .slice(0, count);
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    if (!q) {
      return NextResponse.json({ images: [] });
    }
    const count = Math.min(8, Math.max(1, Number(searchParams.get("count")) || 3));
    const orientation = (searchParams.get("orientation") || "").trim().toLowerCase();
    const cacheKey = `${q.toLowerCase()}|${count}|${orientation}`;

    const cached = getCached(cacheKey);
    if (cached) {
      return NextResponse.json({ images: cached, cached: true });
    }

    let images = [];
    const words = q
      .replace(/[^a-zA-Z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2);
    const shortQ = words.length > 2 ? words.slice(-2).join(" ") : "";
    const firstQ = words.length > 2 ? words.slice(0, 2).join(" ") : "";

    try {
      images = await searchPexels(q, count, orientation);
    } catch {}
    if (images.length === 0) {
      try {
        images = await searchUnsplash(q, count, orientation);
      } catch {}
    }
    if (images.length === 0) {
      try {
        images = await searchOpenverse(q, count, orientation);
      } catch {}
    }
    if (images.length === 0 && orientation) {
      try {
        images = await searchOpenverse(q, count, "");
      } catch {}
    }
    if (images.length === 0 && shortQ) {
      try {
        images = await searchOpenverse(shortQ, count, "");
      } catch {}
    }
    if (images.length === 0 && firstQ && firstQ !== shortQ) {
      try {
        images = await searchOpenverse(firstQ, count, "");
      } catch {}
    }
    if (images.length === 0) {
      try {
        images = await searchWikimedia(q, count);
      } catch {}
    }
    if (images.length === 0 && shortQ) {
      try {
        images = await searchWikimedia(shortQ, count);
      } catch {}
    }

    if (images.length > 0) {
      setCached(cacheKey, images);
    }
    return NextResponse.json({ images });
  } catch (err) {
    console.error("GET /api/stock-images failed", err);
    return NextResponse.json({ images: [] }, { status: 200 });
  }
}
