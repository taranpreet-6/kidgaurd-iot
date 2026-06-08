/**
 * Database connectivity diagnostic script
 * Run: node scripts/check-db.js
 *
 * Checks:
 *  1. DNS resolution of Atlas cluster
 *  2. TCP connectivity to port 27017
 *  3. Full Mongoose connection attempt
 *  4. Prints your current public IP for Atlas whitelist
 */
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mongoose = require("mongoose");
const dns      = require("dns").promises;
const net      = require("net");
const https    = require("https");

const MONGO_URI = process.env.MONGO_URI;
if (!MONGO_URI) { console.error("MONGO_URI not set in .env"); process.exit(1); }

// Extract hostname from mongodb+srv URI
const srvHost = MONGO_URI.replace("mongodb+srv://", "").split("@")[1]?.split("/")[0];

async function getPublicIP() {
  return new Promise((resolve) => {
    https.get("https://api.ipify.org?format=json", (res) => {
      let d = "";
      res.on("data", (c) => (d += c));
      res.on("end", () => resolve(JSON.parse(d).ip));
    }).on("error", () => resolve("unknown"));
  });
}

async function testTCP(host, port) {
  return new Promise((resolve) => {
    const s = net.createConnection({ host, port, timeout: 5000 });
    s.on("connect", () => { s.destroy(); resolve(true); });
    s.on("error",   () => resolve(false));
    s.on("timeout", () => { s.destroy(); resolve(false); });
  });
}

async function main() {
  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("  KidGuard — MongoDB Atlas Connectivity Diagnostic");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  // 1. Public IP
  const publicIP = await getPublicIP();
  console.log(`📍 Your public IP : ${publicIP}`);
  console.log(`   → Add this IP to Atlas: cloud.mongodb.com → Network Access → Add IP\n`);

  // 2. DNS
  console.log(`🔍 Resolving SRV: _mongodb._tcp.${srvHost}`);
  try {
    const srvRecords = await dns.resolveSrv(`_mongodb._tcp.${srvHost}`);
    console.log(`   ✅ SRV resolved — ${srvRecords.length} shard(s) found`);

    for (const srv of srvRecords.slice(0, 2)) {
      const addrs = await dns.resolve4(srv.name).catch(() => []);
      console.log(`   Shard: ${srv.name} → ${addrs[0] || "unresolved"}`);

      // 3. TCP test
      const open = await testTCP(srv.name, srv.port);
      console.log(`   TCP ${srv.name}:${srv.port} → ${open ? "✅ OPEN" : "❌ BLOCKED"}`);
    }
  } catch (e) {
    console.log(`   ❌ DNS failed: ${e.message}`);
  }

  // 4. Full Mongoose connect
  console.log("\n🔌 Attempting Mongoose connection (10s timeout)...");
  try {
    await mongoose.connect(MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 10000,
      bufferCommands: false,
    });
    console.log("   ✅ MongoDB connected successfully!");
    console.log(`   Host: ${mongoose.connection.host}`);
    console.log(`   DB:   ${mongoose.connection.name}`);
    await mongoose.connection.close();
  } catch (e) {
    console.log(`   ❌ Connection failed: ${e.message}`);
    if (e.message.includes("whitelist") || e.message.includes("IP")) {
      console.log("\n   ⚠️  FIX: Add your IP to Atlas Network Access:");
      console.log(`      IP to add: ${publicIP}`);
      console.log("      URL: https://cloud.mongodb.com → Network Access → Add IP Address");
    }
  }

  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
  process.exit(0);
}

main();
