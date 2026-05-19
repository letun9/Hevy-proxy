export const config = { runtime: "edge" };

const HEVY_BASE = "https://api.hevyapp.com/v1";

export default async function handler(req) {
  // CORS headers - allow any origin so your Claude artifact can call this
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };

  // Handle preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  // Only allow GET
  if (req.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Get API key from env
  const apiKey = process.env.HEVY_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "HEVY_API_KEY not set" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Extract path + query from request URL
  const url = new URL(req.url);
  const path = url.searchParams.get("path") || "/workouts";
  const query = url.searchParams.get("query") || "";

  const targetUrl = `${HEVY_BASE}${path}${query ? "?" + query : ""}`;

  try {
    const res = await fetch(targetUrl, {
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
      },
    });

    const data = await res.text();

    return new Response(data, {
      status: res.status,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}
