import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { templateXlsx } from "@/lib/tender-import";

export const runtime = "nodejs";

export async function GET() {
  if (!(await getSession())) return NextResponse.json({ error: "Avtorizatsiya kerak" }, { status: 401 });
  return new NextResponse(await templateXlsx(), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="tenderlar-shablon.xlsx"`,
    },
  });
}
