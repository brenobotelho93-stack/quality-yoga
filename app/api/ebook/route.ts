import type { NextRequest } from "next/server";
import { handleEbook } from "@/lib/server/ebook";
import { orderRepo } from "@/lib/server/orders";
import { ATTEMPT_COOKIE } from "@/lib/server/request";
import { db } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  return handleEbook(
    { orderId: p.get("o"), token: p.get("t"), attempt: req.cookies.get(ATTEMPT_COOKIE)?.value },
    {
      byId: (id) => orderRepo.byId(id),
      sign: async (bucket, file, seconds, download) => {
        const { data, error } = await db().storage.from(bucket).createSignedUrl(file, seconds, { download });
        return error ? null : data.signedUrl;
      },
    },
  );
}
