/**
 * Automatically adds your current public IP to MongoDB Atlas Network Access.
 *
 * Usage:
 *   ATLAS_PUBLIC_KEY=<key> ATLAS_PRIVATE_KEY=<key> ATLAS_PROJECT_ID=<id> node scripts/add-atlas-ip.js
 *
 * Get API keys: cloud.mongodb.com → Access Manager → API Keys → Create API Key
 * Get Project ID: cloud.mongodb.com → Project Settings → Project ID
 *
 * Required Atlas API key role: Project IP Access List Write
 */
require("dotenv").config();
const https = require("https");

const PUBLIC_KEY  = process.env.ATLAS_PUBLIC_KEY;
const PRIVATE_KEY = process.env.ATLAS_PRIVATE_KEY;
const PROJECT_ID  = process.env.ATLAS_PROJECT_ID;

if (!PUBLIC_KEY || !PRIVATE_KEY || !PROJECT_ID) {
  console.error("Missing env vars: ATLAS_PUBLIC_KEY, ATLAS_PRIVATE_KEY, ATLAS_PROJECT_ID");
  console.error("Set them in .env or pass inline:");
  console.error("  ATLAS_PUBLIC_KEY=xxx ATLAS_PRIVATE_KEY=yyy ATLAS_PROJECT_ID=zzz node scripts/add-atlas-ip.js");
  process.exit(1);
}

// Step 1: Get current public IP
function getPublicIP() {
  return new Promise((resolve, reject) => {
    https.get("https://api.ipify.org?format=json", (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => resolve(JSON.parse(data).ip));
    }).on("error", reject);
  });
}

// Step 2: Add IP to Atlas via Admin API (Digest Auth)
function addIPToAtlas(ip) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify([{ ipAddress: ip, comment: `Auto-added by add-atlas-ip.js on ${new Date().toISOString()}` }]);

    // Atlas Admin API uses HTTP Digest authentication
    const url = `https://cloud.mongodb.com/api/atlas/v2/groups/${PROJECT_ID}/accessList`;

    // First request to get the nonce
    const req = https.request(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/vnd.atlas.2023-01-01+json",
      },
    }, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        if (res.statusCode === 401) {
          // Parse WWW-Authenticate for digest
          const wwwAuth = res.headers["www-authenticate"] || "";
          const realm   = (wwwAuth.match(/realm="([^"]+)"/)   || [])[1];
          const nonce   = (wwwAuth.match(/nonce="([^"]+)"/)   || [])[1];
          const qop     = (wwwAuth.match(/qop="([^"]+)"/)     || [])[1];

          if (!nonce) { reject(new Error("No nonce in WWW-Authenticate")); return; }

          const crypto = require("crypto");
          const ha1    = crypto.createHash("md5").update(`${PUBLIC_KEY}:${realm}:${PRIVATE_KEY}`).digest("hex");
          const ha2    = crypto.createHash("md5").update(`POST:/api/atlas/v2/groups/${PROJECT_ID}/accessList`).digest("hex");
          const nc     = "00000001";
          const cnonce = crypto.randomBytes(8).toString("hex");
          const response = crypto.createHash("md5").update(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`).digest("hex");

          const authHeader = `Digest username="${PUBLIC_KEY}", realm="${realm}", nonce="${nonce}", uri="/api/atlas/v2/groups/${PROJECT_ID}/accessList", qop=${qop}, nc=${nc}, cnonce="${cnonce}", response="${response}"`;

          const req2 = https.request(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Accept": "application/vnd.atlas.2023-01-01+json",
              "Authorization": authHeader,
              "Content-Length": Buffer.byteLength(body),
            },
          }, (res2) => {
            let d2 = "";
            res2.on("data", (c) => (d2 += c));
            res2.on("end", () => resolve({ status: res2.statusCode, body: d2 }));
          });
          req2.on("error", reject);
          req2.write(body);
          req2.end();
        } else {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

async function main() {
  console.log("Fetching your current public IP...");
  const ip = await getPublicIP();
  console.log(`Your IP: ${ip}`);
  console.log(`Adding to Atlas project: ${PROJECT_ID}...`);

  const result = await addIPToAtlas(ip);

  if (result.status === 201 || result.status === 200) {
    console.log(`✅ IP ${ip} added to Atlas Network Access successfully`);
    console.log("Restart your backend server — it should connect now.");
  } else if (result.status === 409) {
    console.log(`ℹ️  IP ${ip} is already in the Atlas access list`);
  } else {
    console.error(`❌ Failed (HTTP ${result.status}):`, result.body);
    console.error("\nManual steps:");
    console.error(`  1. Go to https://cloud.mongodb.com`);
    console.error(`  2. Network Access → Add IP Address`);
    console.error(`  3. Enter: ${ip}`);
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
