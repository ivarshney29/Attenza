import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Set up standard express middlewares
  app.use(express.json({ limit: "15mb" }));

  // In-memory sync code storage
  const syncStorage = new Map<string, any>();

  // Helper generator to produce clean 4-letter uppercase code combinations
  function generate4LetterCode(): string {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    let code = "";
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    if (syncStorage.has(code)) {
      return generate4LetterCode();
    }
    return code;
  }

  // --- API Routes ---
  
  // Endpoint to store database payload and receive a 4-letter sync code
  app.post("/api/sync/store", (req, res) => {
    const { payload } = req.body;
    if (!payload) {
      return res.status(400).json({ error: "No payload provided for synchronization." });
    }

    const code = generate4LetterCode();
    syncStorage.set(code, payload);

    // Auto-expire keys after 1 hour to prevent memory leaks
    setTimeout(() => {
      syncStorage.delete(code);
    }, 60 * 60 * 1000);

    return res.json({ success: true, code });
  });

  // Endpoint to retrieve database payload using a 4-letter sync code
  app.get("/api/sync/retrieve/:code", (req, res) => {
    const code = (req.params.code || "").trim().toUpperCase();
    if (!code || code.length !== 4) {
      return res.status(400).json({ error: "Sync code must be exactly 4 letters." });
    }

    if (!syncStorage.has(code)) {
      return res.status(404).json({ error: "Invalid code or synchronization code has expired." });
    }

    const payload = syncStorage.get(code);
    return res.json({ success: true, payload });
  });

  // Health check endpoint
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  // --- Vite & Client Application Mounting ---
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    // Support single-page-app routing fallback (using Express v4 syntax)
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Attenza Server] running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server", err);
});
