/* eslint-disable @typescript-eslint/no-explicit-any */
import { etag, ifNoneMatchMatches } from "../../../../http-cache";
import { authenticate, db, json, snapshot } from "../../../_lib/gfc";

export async function GET(request: Request, { params }: { params: Promise<{ tableId: string }> }) {
  const { tableId } = await params; const session = await authenticate(request, tableId); if (!session) return json({ ok: false, code: "SESSION_REQUIRED", message: "Session required" }, { status: 401 });
  const table = await db().prepare("SELECT * FROM tables WHERE table_id=?").bind(tableId).first<any>(); if (!table) return json({ ok: false, code: "TABLE_NOT_FOUND", message: "Table not found" }, { status: 404 });
  const tag = etag(table.state_version); if (ifNoneMatchMatches(request.headers.get("if-none-match"), tag)) return new Response(null, { status: 304, headers: { ETag: tag, "Cache-Control": "private, no-store" } });
  return json({ ok: true, snapshot: await snapshot(table, session) }, { headers: { ETag: tag, "Cache-Control": "private, no-store" } });
}
