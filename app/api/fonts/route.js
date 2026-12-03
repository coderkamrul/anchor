import { NextResponse } from "next/server";
import { DEFAULT_POPULAR_FONTS } from "@/lib/google-fonts";

const CACHE_TTL_MS = 1000 * 60 * 60 * 12;
let cachedItems = null;
let cachedAt = 0;

/**
 * Server-side Google Fonts catalog proxy reading GOOGLE_FONTS_API_KEY from
 * runtime environment variables so the API key never ships in client bundles.
 */
export async function GET() {
  if (cachedItems && Date.now() - cachedAt < CACHE_TTL_MS) {
    return NextResponse.json({ items: cachedItems, source: "cache" });
  }

  const apiKey =
    process.env.GOOGLE_FONTS_API_KEY ||
    process.env.NEXT_PUBLIC_GOOGLE_FONTS_API_KEY;

  if (!apiKey) {
    return NextResponse.json({
      items: DEFAULT_POPULAR_FONTS,
      source: "fallback",
    });
  }

  try {
    const url = `https://www.googleapis.com/webfonts/v1/webfonts?key=${encodeURIComponent(
      apiKey,
    )}&sort=popularity`;
    const res = await fetch(url, { next: { revalidate: 43200 } });
    if (!res.ok) {
      throw new Error(`Google Fonts API returned ${res.status}`);
    }
    const data = await res.json();
    if (Array.isArray(data.items) && data.items.length > 0) {
      cachedItems = data.items.map((item) => ({
        family: item.family,
        category: item.category || "sans-serif",
        variants: item.variants || ["regular"],
      }));
      cachedAt = Date.now();
      return NextResponse.json({ items: cachedItems, source: "api" });
    }
  } catch (err) {
    console.warn("Google Fonts proxy fallback triggered:", err);
  }

  return NextResponse.json({
    items: DEFAULT_POPULAR_FONTS,
    source: "fallback",
  });
}
