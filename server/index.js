/**
 * Clicky Proxy Server (Railway)
 *
 * Single route that forwards chat completion requests to OpenRouter.
 * The Swift app sends OpenAI-format requests here; this server adds
 * the Authorization header and streams the response back.
 *
 * Environment variables:
 *   OPENROUTER_API_KEY — your OpenRouter API key
 *   PORT              — set automatically by Railway
 */

const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

// Parse JSON bodies (large limit for base64 images in vision requests)
app.use(express.json({ limit: "50mb" }));

app.post("/chat", async (req, res) => {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "OPENROUTER_API_KEY not configured" });
  }

  try {
    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(req.body),
      }
    );

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(
        `[/chat] OpenRouter API error ${response.status}: ${errorBody}`
      );
      return res
        .status(response.status)
        .set("Content-Type", "application/json")
        .send(errorBody);
    }

    // Stream the SSE response back to the Swift client
    const contentType =
      response.headers.get("content-type") || "text/event-stream";
    res.set("Content-Type", contentType);
    res.set("Cache-Control", "no-cache");
    res.set("Connection", "keep-alive");

    // Pipe the response body directly to the client
    const reader = response.body.getReader();
    const pump = async () => {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          res.end();
          return;
        }
        res.write(value);
      }
    };
    await pump();
  } catch (error) {
    console.error("[/chat] Unhandled error:", error);
    res.status(500).json({ error: String(error) });
  }
});

// Health check for Railway
app.get("/", (_req, res) => {
  res.json({ status: "ok", service: "clicky-proxy" });
});

app.listen(PORT, () => {
  console.log(`Clicky proxy running on port ${PORT}`);
});
