const HEVY_BASE = "https://api.hevyapp.com/v1";

module.exports = async function handler(req, res) {
  // CORS - set before everything
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Max-Age", "86400");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const apiKey = process.env.HEVY_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "HEVY_API_KEY not set" });

  const path = req.query.path || "/workouts";
  const query = req.query.query || "";
  const targetUrl = `${HEVY_BASE}${path}${query ? "?" + query : ""}`;

  try {
    const response = await fetch(targetUrl, {
      headers: { "api-key": apiKey, "Content-Type": "application/json" },
    });
    const data = await response.text();
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.status(response.status).send(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
