const crypto = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");

const HOST = "127.0.0.1";
const BASE_PORT = Number(process.env.PORT) || 4000;
const MAX_PORT = BASE_PORT + 20;
const PUBLIC_DIR = path.join(__dirname, "public");
const PHOTO_DB_PATH = path.join(__dirname, "data", "photos.json");

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml; charset=utf-8",
  ".webp": "image/webp"
};

let catApiCache = {
  expiresAt: 0,
  ids: []
};

const fallbackPhotos = [
  {
    id: "cataas-random",
    provider: "Cataas fallback",
    template: "https://cataas.com/cat?width=1200&height=900&fit=cover&seed={seed}"
  },
  {
    id: "cataas-cute",
    provider: "Cataas fallback",
    template: "https://cataas.com/cat/cute?width=1200&height=900&fit=cover&seed={seed}"
  },
  {
    id: "cataas-sleepy",
    provider: "Cataas fallback",
    template: "https://cataas.com/cat/sleepy?width=1200&height=900&fit=cover&seed={seed}"
  }
];

const server = http.createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);

    if (req.method === "GET" && requestUrl.pathname === "/api/health") {
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "GET" && requestUrl.pathname === "/api/photos/random") {
      const photo = await getRandomPhoto();
      return sendJson(res, 200, photo);
    }

    if (requestUrl.pathname.startsWith("/api/")) {
      return sendJson(res, 404, { error: "API route not found" });
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      return sendJson(res, 405, { error: "Method not allowed" });
    }

    return serveStatic(req, res, requestUrl.pathname);
  } catch (error) {
    console.error(error);
    return sendJson(res, 500, { error: "Internal server error" });
  }
});

async function getRandomPhoto() {
  const remotePhoto = await tryGetCataasPhoto();
  if (remotePhoto) {
    return remotePhoto;
  }

  const photos = await readPhotoDb();
  const seed = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const selected = pickRandom(photos.length ? photos : fallbackPhotos);
  return {
    id: `${selected.id}-${seed}`,
    provider: selected.provider || "Local JSON DB",
    source: "local-json-db",
    url: selected.template.replace(/\{seed\}/g, encodeURIComponent(seed))
  };
}

async function tryGetCataasPhoto() {
  if (typeof fetch !== "function") {
    return null;
  }

  try {
    const ids = await getCataasIds();
    if (!ids.length) {
      return null;
    }

    const id = pickRandom(ids);
    return {
      id: `cataas-${id}`,
      provider: "Cataas API",
      source: "remote-api",
      url: `https://cataas.com/cat/${encodeURIComponent(id)}?width=1200&height=900&fit=cover`
    };
  } catch {
    return null;
  }
}

async function getCataasIds() {
  const now = Date.now();
  if (catApiCache.expiresAt > now && catApiCache.ids.length) {
    return catApiCache.ids;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1800);
  const skip = Math.floor(Math.random() * 120);

  try {
    const response = await fetch(`https://cataas.com/api/cats?limit=40&skip=${skip}`, {
      headers: { accept: "application/json" },
      signal: controller.signal
    });

    if (!response.ok) {
      return [];
    }

    const payload = await response.json();
    const ids = Array.isArray(payload)
      ? payload.map((cat) => cat && (cat._id || cat.id)).filter(Boolean)
      : [];

    catApiCache = {
      expiresAt: now + 5 * 60 * 1000,
      ids
    };

    return ids;
  } finally {
    clearTimeout(timeout);
  }
}

async function readPhotoDb() {
  try {
    const raw = await fsp.readFile(PHOTO_DB_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.photos) ? parsed.photos : [];
  } catch {
    return fallbackPhotos;
  }
}

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

async function serveStatic(req, res, pathname) {
  const decodedPath = decodeURIComponent(pathname);
  const cleanPath = decodedPath === "/" ? "/index.html" : decodedPath;
  const filePath = path.normalize(path.join(PUBLIC_DIR, cleanPath));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    return sendJson(res, 403, { error: "Forbidden" });
  }

  try {
    const stat = await fsp.stat(filePath);
    if (stat.isDirectory()) {
      return serveStatic(req, res, path.join(cleanPath, "index.html"));
    }

    const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Length": stat.size,
      "Content-Type": contentType
    });

    if (req.method === "HEAD") {
      return res.end();
    }

    return fs.createReadStream(filePath).pipe(res);
  } catch (error) {
    if (error.code === "ENOENT") {
      return sendJson(res, 404, { error: "File not found" });
    }
    throw error;
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body),
    "Content-Type": "application/json; charset=utf-8"
  });
  res.end(body);
}

let currentPort = BASE_PORT;
server.on("error", (error) => {
  if (error.code === "EADDRINUSE" && currentPort < MAX_PORT) {
    currentPort += 1;
    server.listen(currentPort, HOST);
    return;
  }

  console.error(error);
  process.exit(1);
});

server.listen(currentPort, HOST, () => {
  console.log(`Card builder is running at http://${HOST}:${currentPort}`);
});
