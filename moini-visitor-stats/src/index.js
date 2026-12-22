const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const COUNTRY = /^[A-Z]{2}$/;
const allowedRanges = new Set(["7", "30", "all"]);

function reply(data, status, origin) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff"
  });
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  return new Response(JSON.stringify(data), {status, headers});
}

async function sha256(value) {
  const result = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return Array.from(new Uint8Array(result),byte=>byte.toString(16).padStart(2,"0")).join("");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(x=>x.trim()).filter(Boolean);
    const origin = request.headers.get("Origin");
    const corsOrigin = origin && allowed.includes(origin) ? origin : null;
    if (origin && !corsOrigin) return reply({error:"Origin not allowed"},403,null);
    if (request.method === "OPTIONS") {
      if (!corsOrigin) return reply({error:"Origin not allowed"},403,null);
      return new Response(null,{status:204,headers:{
        "Access-Control-Allow-Origin":corsOrigin,
        "Access-Control-Allow-Methods":"GET, POST, OPTIONS",
        "Access-Control-Allow-Headers":"Content-Type",
        "Access-Control-Max-Age":"86400",
        "Vary":"Origin"
      }});
    }

    try {
      if (url.pathname === "/api/visit" && request.method === "POST") {
        if (!corsOrigin) return reply({error:"Origin required"},403,null);
        if (request.headers.get("Sec-GPC")==="1" || request.headers.get("DNT")==="1") {
          return reply({recorded:false,reason:"privacy preference"},200,corsOrigin);
        }
        const limit=Number(request.headers.get("Content-Length")||0);
        if (limit>512) return reply({error:"Payload too large"},413,corsOrigin);
        const text=await request.text();
        if (text.length>512) return reply({error:"Payload too large"},413,corsOrigin);
        let payload; try {payload=JSON.parse(text);} catch {return reply({error:"Invalid JSON"},400,corsOrigin);}
        if (!payload || typeof payload.browserId!=="string" || typeof payload.eventId!=="string" ||
            !UUID.test(payload.browserId) || !UUID.test(payload.eventId)) {
          return reply({error:"Invalid visit identifiers"},400,corsOrigin);
        }
        // Cloudflare determines the country from request metadata; the visitor
        // cannot set a country through JSON. No raw IP, user-agent, or name stored.
        const detected=request.cf?.country;
        const country=typeof detected==="string" && COUNTRY.test(detected) && !["XX","T1","ZZ"].includes(detected)?detected:"ZZ";
        const hash=await sha256(payload.browserId);
        const result=await env.DB.prepare(
          "INSERT OR IGNORE INTO page_visits(event_id,browser_hash,country,visited_at) VALUES(?,?,?,?)"
        ).bind(payload.eventId,hash,country,new Date().toISOString()).run();
        return reply({recorded:result.meta.changes===1},200,corsOrigin);
      }

      if (url.pathname === "/api/stats" && request.method === "GET") {
        const range=url.searchParams.get("range")||"all";
        if (!allowedRanges.has(range)) return reply({error:"Invalid range"},400,corsOrigin);
        const now=new Date();
        const start=range==="all"?"1970-01-01T00:00:00.000Z":new Date(now.getTime()-Number(range)*86400000).toISOString();
        // Batch reads share one transaction for consistent summary and breakdown.
        const [summary,countries,daily]=await env.DB.batch([
          env.DB.prepare("SELECT COUNT(*) AS visits, COUNT(DISTINCT browser_hash) AS unique_visitors, COUNT(DISTINCT CASE WHEN country <> 'ZZ' THEN country END) AS countries FROM page_visits WHERE visited_at >= ?").bind(start),
          env.DB.prepare("SELECT country, COUNT(*) AS visits, COUNT(DISTINCT browser_hash) AS unique_visitors FROM page_visits WHERE visited_at >= ? GROUP BY country ORDER BY visits DESC,country ASC").bind(start),
          env.DB.prepare("SELECT substr(visited_at,1,10) AS day, COUNT(*) AS visits, COUNT(DISTINCT browser_hash) AS unique_visitors FROM page_visits WHERE visited_at >= ? GROUP BY day ORDER BY day DESC LIMIT 30").bind(start)
        ]);
        return reply({range,updatedAt:now.toISOString(),summary:summary.results[0],countries:countries.results,daily:daily.results.reverse()},200,corsOrigin);
      }

      return reply({error:"Not found"},404,corsOrigin);
    } catch (error) {
      // Don't expose D1 internals or personal/device data to the browser.
      return reply({error:"Statistics temporarily unavailable. Check D1 binding and schema."},503,corsOrigin);
    }
  }
};
