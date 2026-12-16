import { NextRequest, NextResponse } from "next/server";
import { accountFromRequest } from "@/server/auth";

import { guard } from "@/server/http";

export const runtime = "nodejs";

export const GET = (request: NextRequest) => guard(() => handle(request));

async function handle(request: NextRequest) {
  const account = await accountFromRequest(request);
  return NextResponse.json({ account });
}
