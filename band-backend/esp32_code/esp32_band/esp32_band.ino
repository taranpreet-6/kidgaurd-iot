/*
 * KidGuard Band v9.0 — CLEAN FROM SCRATCH
 * WiFi: Taranpreet / taran123
 * HOST: 172.20.10.2 (laptop IP on iPhone hotspot)
 *
 * Sequence:
 *   Boot splash → Connect WiFi → QR code (30s)
 *   → Slide 1: Vitals (HR + SpO2)
 *   → Slide 2: Health & Sleep
 *   → Slide 3: AI Tip
 *   → repeat slides every 5s
 */

#include <WiFi.h>
#include <esp_system.h>
#include <soc/soc.h>
#include <soc/rtc_cntl_reg.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <ArduinoJson.h>
#include <U8g2lib.h>
#include <MPU6050.h>
#include "MAX30105.h"
#include "heartRate.h"
#include "qrcode.h"

// ─── CONFIG ──────────────────────────────────────────────
const char* SSID         = "Taranpreet";
const char* PASS         = "taran123";
const char* HOST         = "172.20.10.2";
const int   PORT_BACK    = 5000;
const int   PORT_FRONT   = 5173;
// ─────────────────────────────────────────────────────────

#define SDA_PIN 21
#define SCL_PIN 22

// URLs built in setup()
char urlData[80];       // POST sensor data
char urlAnalytics[160]; // GET analytics
char urlFrontend[40];   // shown in QR

// OLED SH1106 128x64
// U8G2_R0 = normal, U8G2_R2 = 180 flip — try R0 first
U8G2_SH1106_128X64_NONAME_F_HW_I2C u8(U8G2_R0, U8X8_PIN_NONE);

// Sensors
MPU6050  mpu;
MAX30105 max30;

// Flags
bool oledOK = false;
bool mpuOK  = false;
bool maxOK  = false;
bool wifiOK = false;

// Motion
float aX=0, aY=0, aZ=9.8;
float gX=0, gY=0, gZ=0;

// Heart rate
byte  hrBuf[4] = {0};
byte  hrIdx    = 0;
long  lastBeat = 0;
int   HR       = 0;
int   SpO2     = 0;
bool  finger   = false;

// AI values from backend
int   aiHealth    = 50;
int   aiProb      = 0;
int   aiScreenMin = 0;
float aiSleep     = 0.0;
char  aiStatus[8] = "---";
char  aiSleepSt[8]= "NO";
char  aiTip[80]   = "Stay healthy!";

// Timers
unsigned long tSend  = 0;
unsigned long tAI    = 0;
unsigned long tOled  = 0;
unsigned long tSlide = 0;
int  sends   = 0;
byte slide   = 0;   // 0=vitals 1=health 2=screentime 3=tip

// ─────────────────────────────────────────────────────────
// Draw boot splash
// ─────────────────────────────────────────────────────────
void splash(const char* msg1, const char* msg2 = "") {
  if (!oledOK) return;
  u8.clearBuffer();
  u8.setFont(u8g2_font_logisoso16_tr);
  u8.drawStr(10, 20, "KidGuard");
  u8.setFont(u8g2_font_7x13B_tr);
  u8.drawStr(0, 40, msg1);
  u8.setFont(u8g2_font_6x10_tr);
  u8.drawStr(0, 56, msg2);
  u8.sendBuffer();
}

// ─────────────────────────────────────────────────────────
// SLIDE: QR code
// ─────────────────────────────────────────────────────────
void drawQR() {
  if (!oledOK) return;
  QRCode qr;
  uint8_t buf[qrcode_getBufferSize(3)];
  qrcode_initText(&qr, buf, 3, ECC_LOW, urlFrontend);

  u8.clearBuffer();

  // Label top
  u8.setFont(u8g2_font_5x7_tr);
  u8.drawStr(0, 8, "Scan to open dashboard:");

  // QR — 2x2px per module starting at y=11
  for (uint8_t y = 0; y < qr.size; y++)
    for (uint8_t x = 0; x < qr.size; x++)
      if (qrcode_getModule(&qr, x, y))
        u8.drawBox(x*2, 11 + y*2, 2, 2);

  // URL bottom
  u8.setFont(u8g2_font_4x6_tr);
  u8.drawStr(0, 63, urlFrontend);

  u8.sendBuffer();
}

// ─────────────────────────────────────────────────────────
// SLIDE 1: Vitals — HR + SpO2 + posture
// ─────────────────────────────────────────────────────────
void drawVitals() {
  if (!oledOK) return;
  u8.clearBuffer();

  // Header
  u8.setFont(u8g2_font_7x13B_tr);
  u8.drawStr(0, 12, "KidGuard");
  u8.setFont(u8g2_font_5x7_tr);
  u8.drawStr(84, 12, wifiOK ? "WiFi:OK" : "No WiFi");
  u8.drawHLine(0, 14, 128);

  // HR — left side
  u8.setFont(u8g2_font_5x7_tr);
  u8.drawStr(0, 26, "Heart Rate");
  u8.setFont(u8g2_font_logisoso16_tr);
  if (finger && HR > 0) {
    char b[8]; snprintf(b, 8, "%d", HR);
    u8.drawStr(0, 46, b);
    u8.setFont(u8g2_font_5x7_tr);
    u8.drawStr(0, 56, "bpm");
  } else {
    u8.drawStr(0, 46, "--");
    u8.setFont(u8g2_font_5x7_tr);
    u8.drawStr(0, 56, finger ? "reading..." : "no finger");
  }

  // Divider
  u8.drawVLine(68, 14, 50);

  // SpO2 — right side
  u8.setFont(u8g2_font_5x7_tr);
  u8.drawStr(72, 26, "SpO2");
  u8.setFont(u8g2_font_logisoso16_tr);
  if (finger && SpO2 > 0) {
    char b[8]; snprintf(b, 8, "%d%%", SpO2);
    u8.drawStr(72, 46, b);
  } else {
    u8.drawStr(72, 46, "--%");
  }
  u8.setFont(u8g2_font_5x7_tr);
  u8.drawStr(72, 56, "oxygen");

  // Footer
  u8.drawHLine(0, 57, 128);
  u8.setFont(u8g2_font_4x6_tr);
  char foot[24]; snprintf(foot, 24, "sends:%d  az:%.2f", sends, aZ);
  u8.drawStr(0, 64, foot);

  u8.sendBuffer();
}

// ─────────────────────────────────────────────────────────
// SLIDE 2: Health & Sleep
// ─────────────────────────────────────────────────────────
void drawHealth() {
  if (!oledOK) return;
  u8.clearBuffer();

  u8.setFont(u8g2_font_7x13B_tr);
  u8.drawStr(0, 12, "Health & Sleep");
  u8.drawHLine(0, 14, 128);

  // Health score — left
  u8.setFont(u8g2_font_5x7_tr);
  u8.drawStr(0, 26, "Health");
  u8.setFont(u8g2_font_logisoso16_tr);
  char hs[8]; snprintf(hs, 8, "%d", aiHealth);
  u8.drawStr(0, 46, hs);
  u8.setFont(u8g2_font_5x7_tr);
  u8.drawStr(0, 56, "/100");
  u8.setFont(u8g2_font_4x6_tr);
  u8.drawStr(0, 64, aiHealth>70?"Healthy":aiHealth>40?"Moderate":"At Risk");

  // Divider
  u8.drawVLine(68, 14, 50);

  // Sleep — right
  u8.setFont(u8g2_font_5x7_tr);
  u8.drawStr(72, 26, "Sleep");
  u8.setFont(u8g2_font_logisoso16_tr);
  char sl[10]; snprintf(sl, 10, "%.1fh", aiSleep);
  u8.drawStr(72, 46, sl);
  u8.setFont(u8g2_font_5x7_tr);
  u8.drawStr(72, 56, "of 8h");
  u8.setFont(u8g2_font_4x6_tr);
  u8.drawStr(72, 64, aiSleepSt);

  u8.sendBuffer();
}

// ─────────────────────────────────────────────────────────
// SLIDE 3: Screen Time AI
// ─────────────────────────────────────────────────────────
void drawScreenTime() {
  if (!oledOK) return;
  u8.clearBuffer();

  u8.setFont(u8g2_font_7x13B_tr);
  u8.drawStr(0, 12, "Screen Time AI");
  u8.drawHLine(0, 14, 128);

  // AI Risk — left
  u8.setFont(u8g2_font_5x7_tr);
  u8.drawStr(0, 26, "AI Risk:");
  u8.setFont(u8g2_font_7x13B_tr);
  u8.drawStr(0, 42, aiStatus);   // e.g. "HIGH" / "LOW" / "---"

  // Divider
  u8.drawVLine(68, 14, 50);

  // Probability + screen time — right
  u8.setFont(u8g2_font_5x7_tr);
  u8.drawStr(72, 26, "Prob:");
  char pb[8]; snprintf(pb, 8, "%d%%", aiProb);
  u8.setFont(u8g2_font_logisoso16_tr);
  u8.drawStr(72, 44, pb);

  // Footer
  u8.drawHLine(0, 55, 128);
  u8.setFont(u8g2_font_4x6_tr);
  char foot[32]; snprintf(foot, 32, "Today: %d min", aiScreenMin);
  u8.drawStr(0, 63, foot);

  u8.sendBuffer();
}

// ─────────────────────────────────────────────────────────
// SLIDE 4: AI Tip — word wrap
// ─────────────────────────────────────────────────────────
void drawTip() {
  if (!oledOK) return;
  u8.clearBuffer();

  u8.setFont(u8g2_font_7x13B_tr);
  u8.drawStr(0, 12, "AI Tip");
  u8.drawHLine(0, 14, 128);

  // Simple word-wrap into 3 lines of ~21 chars each
  char t[80]; strncpy(t, aiTip, 79); t[79]=0;
  char L1[22]={0}, L2[22]={0}, L3[22]={0};
  int len = strlen(t), li=0, ci=0, ws=0;
  for (int i=0; i<=len && li<3; i++) {
    if (t[i]==' ' || t[i]=='\0') {
      int wl = i-ws;
      if (ci+wl > 21) { li++; ci=0; if(li>=3) break; }
      if (ci>0) { if(li==0)L1[ci]=li==1?L2[ci]=li==2?L3[ci]=' ':' ':' '; ci++; }
      char* dst = li==0?L1:li==1?L2:L3;
      strncpy(dst+ci, t+ws, wl);
      ci+=wl; ws=i+1;
    }
  }

  u8.setFont(u8g2_font_6x10_tr);
  if (L1[0]) u8.drawStr(0, 28, L1);
  if (L2[0]) u8.drawStr(0, 40, L2);
  if (L3[0]) u8.drawStr(0, 52, L3);

  u8.drawHLine(0, 55, 128);
  u8.setFont(u8g2_font_4x6_tr);
  u8.drawStr(0, 63, wifiOK ? urlFrontend : "Connect WiFi");

  u8.sendBuffer();
}

// ─────────────────────────────────────────────────────────
// Fetch AI data from backend
// ─────────────────────────────────────────────────────────
void fetchAI() {
  if (!wifiOK) return;
  HTTPClient h;
  h.begin(urlAnalytics);
  h.setTimeout(8000);
  int code = h.GET();
  if (code == 200) {
    JsonDocument doc;
    DeserializationError e = deserializeJson(doc, h.getString());
    if (!e) {
      aiHealth    = doc["summary"]["healthScore"]       | 50;
      aiProb      = doc["summary"]["screenProbability"] | 0;
      aiScreenMin = doc["summary"]["screenTimeMin"]     | 0;
      aiSleep     = doc["summary"]["sleepHours"]        | 0.0f;
      strncpy(aiStatus,  doc["summary"]["screenStatus"] | "---", 7);  aiStatus[7]=0;
      strncpy(aiSleepSt, doc["summary"]["sleepStatus"]  | "NO",  7);  aiSleepSt[7]=0;
      if (doc["recommendations"].size() > 0) {
        strncpy(aiTip, doc["recommendations"][0]["message"] | "Stay healthy!", 79);
      } else {
        strncpy(aiTip, "All good! Keep it up.", 79);
      }
      aiTip[79] = 0;
      Serial.printf("[AI] %s %d%% health=%d sleep=%.1fh tip=%s\n",
                    aiStatus, aiProb, aiHealth, aiSleep, aiTip);
    }
  } else {
    Serial.printf("[AI] HTTP %d\n", code);
  }
  h.end();
}

// ─────────────────────────────────────────────────────────
// SETUP
// ─────────────────────────────────────────────────────────
void setup() {
  // Run at 80MHz — reduces current draw, prevents brownout on USB
  setCpuFrequencyMhz(80);

  // Disable brownout detector so USB power fluctuations don't reset the board
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0);

  Serial.begin(115200);
  delay(400);
  Serial.println("\n=== KidGuard v9.0 ===");

  // Build URLs
  snprintf(urlData,      sizeof(urlData),      "http://%s:%d/data", HOST, PORT_BACK);
  snprintf(urlAnalytics, sizeof(urlAnalytics),  "http://%s:%d/api/sensor/analytics/band001?childName=Child", HOST, PORT_BACK);
  snprintf(urlFrontend,  sizeof(urlFrontend),   "http://%s:%d", HOST, PORT_FRONT);
  Serial.println(urlData);
  Serial.println(urlFrontend);

  // I2C
  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(400000);
  delay(200);

  // OLED
  Serial.print("OLED... ");
  if (u8.begin()) {
    u8.setContrast(255);
    oledOK = true;
    Serial.println("OK");
  } else {
    Serial.println("FAIL");
  }
  splash("Starting...", "v9.0");
  delay(1000);

  // MPU6050
  Serial.print("MPU6050... ");
  mpu.initialize();
  if (mpu.testConnection()) {
    mpuOK = true;
    Serial.println("OK");
  } else {
    MPU6050 m2(0x69); m2.initialize();
    if (m2.testConnection()) { mpu=m2; mpuOK=true; Serial.println("OK @0x69"); }
    else Serial.println("FAIL");
  }

  // MAX30102
  Serial.print("MAX30102... ");
  if (max30.begin(Wire, I2C_SPEED_FAST)) {
    max30.setup(60, 4, 2, 400, 411, 4096);
    max30.setPulseAmplitudeRed(0x1F);
    max30.setPulseAmplitudeIR(0x1F);
    max30.setPulseAmplitudeGreen(0);
    maxOK = true;
    Serial.println("OK");
  } else {
    Serial.println("FAIL");
  }

  // WiFi — lower power to prevent brownout on USB power
  splash("WiFi...", SSID);
  WiFi.mode(WIFI_STA);
  delay(500);                              // settle before radio on
  WiFi.setTxPower(WIFI_POWER_MINUS_1dBm); // absolute minimum TX power
  WiFi.begin(SSID, PASS);
  Serial.printf("Connecting to %s ", SSID);
  int t = 0;
  while (WiFi.status() != WL_CONNECTED && t < 30) {
    delay(500); Serial.print("."); t++;
    yield();  // feed watchdog
  }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) {
    wifiOK = true;
    Serial.printf("WiFi OK: %s\n", WiFi.localIP().toString().c_str());
    char ip[32]; snprintf(ip, 32, "%s", WiFi.localIP().toString().c_str());
    splash("WiFi OK!", ip);
    delay(1500);
    fetchAI();
  } else {
    Serial.println("WiFi FAILED");
    splash("WiFi FAILED", "Check hotspot ON");
    delay(2000);
  }

  Serial.printf("OLED:%s MPU:%s MAX:%s WiFi:%s\n",
    oledOK?"OK":"X", mpuOK?"OK":"X", maxOK?"OK":"X", wifiOK?"OK":"X");
  Serial.println("time   HR  SpO2  aZ    gX    sends");
}

// ─────────────────────────────────────────────────────────
// LOOP
// ─────────────────────────────────────────────────────────
void loop() {
  unsigned long now = millis();

  // ── WiFi watchdog ─────────────────────────────────────
  static unsigned long tRecon = 0;
  if (!wifiOK && now - tRecon > 15000) {
    tRecon = now;
    WiFi.disconnect(); delay(100);
    WiFi.begin(SSID, PASS); delay(6000);
    wifiOK = (WiFi.status() == WL_CONNECTED);
    if (wifiOK) Serial.printf("WiFi back: %s\n", WiFi.localIP().toString().c_str());
  }

  // ── MPU6050 ───────────────────────────────────────────
  if (mpuOK) {
    int16_t ax,ay,az,gx,gy,gz;
    mpu.getMotion6(&ax,&ay,&az,&gx,&gy,&gz);
    aX=ax/16384.0f; aY=ay/16384.0f; aZ=az/16384.0f;
    gX=gx/131.0f;   gY=gy/131.0f;   gZ=gz/131.0f;
  }

  // ── MAX30102 ──────────────────────────────────────────
  if (maxOK) {
    long ir  = max30.getIR();
    long red = max30.getRed();
    finger = (ir > 50000);
    if (!finger) { HR=0; SpO2=0; }
    else {
      if (checkForBeat(ir)) {
        long d = millis()-lastBeat; lastBeat=millis();
        float bpm = 60000.0f/d;
        if (bpm>30 && bpm<200) {
          hrBuf[hrIdx++]=(byte)bpm; hrIdx%=4;
          HR=0; for(int i=0;i<4;i++) HR+=hrBuf[i]; HR/=4;
        }
      }
      if (red>10000 && ir>10000) {
        float r=(float)red/(float)ir;
        SpO2=constrain((int)(110.0f-25.0f*r),90,100);
      }
    }
  }

  // ── Send data every 1s ────────────────────────────────
  if (wifiOK && now-tSend>=1000) {
    tSend=now;
    HTTPClient h;
    h.begin(urlData);
    h.addHeader("Content-Type","application/json");
    h.setTimeout(3000);
    JsonDocument doc;
    doc["deviceId"] ="band001";
    doc["accelX"]   =aX; doc["accelY"]=aY; doc["accelZ"]=aZ;
    doc["gyroX"]    =gX; doc["gyroY"] =gY; doc["gyroZ"] =gZ;
    doc["heartRate"]=HR; doc["spO2"]  =SpO2;
    String body; serializeJson(doc,body);
    int code=h.POST(body); h.end(); sends++;
    if (code==200||code==201)
      Serial.printf("%5lu  %3d  %3d%%  %.2f  %.2f  #%d\n",
                    now/1000,HR,SpO2,aZ,gX,sends);
    else
      Serial.printf("%5lu  HTTP err %d\n", now/1000, code);
  }

  // ── Fetch AI every 30s ────────────────────────────────
  if (now-tAI>=30000) { tAI=now; fetchAI(); }

  // ── OLED refresh every 400ms ──────────────────────────
  if (now-tOled>=400) {
    tOled=now;
    if (now < 30000UL) {
      // First 30s: QR code
      drawQR();
    } else {
      // Cycle slides every 5s
      if (now-tSlide>=5000) { tSlide=now; slide=(slide+1)%4; }
      switch(slide) {
        case 0: drawVitals();     break;
        case 1: drawHealth();     break;
        case 2: drawScreenTime(); break;
        case 3: drawTip();        break;
      }
    }
  }

  delay(5);
}
