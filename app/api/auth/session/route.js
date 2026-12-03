import { NextResponse } from "next/server";
import {
  getSessionUser,
  isD1Configured,
  isEmailConfigured,
  isGoogleConfigured,
  isR2Configured,
  isWhopConfigured,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const configured = isD1Configured();
  const r2Configured = isR2Configured();
  const emailConfigured = isEmailConfigured();
  const googleConfigured = isGoogleConfigured();
  const whopConfigured = isWhopConfigured();

  if (!configured) {
    return NextResponse.json({
      configured: false,
      r2Configured,
      emailConfigured,
      googleConfigured,
      whopConfigured,
      user: null,
    });
  }

  const user = await getSessionUser();
  return NextResponse.json({
    configured: true,
    r2Configured,
    emailConfigured,
    googleConfigured,
    whopConfigured,
    user,
  });
}
