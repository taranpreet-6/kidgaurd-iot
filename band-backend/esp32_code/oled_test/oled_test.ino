/*
 * ══════════════════════════════════════════════════════
 *  KidGuard — OLED Blank Screen Diagnostic
 *  Upload this FIRST. It tries every possible fix.
 *  Serial Monitor: 115200 baud
 * ══════════════════════════════════════════════════════
 *
 *  This sketch tests 8 things in order:
 *  1. I2C scan — finds your OLED address
 *  2. Tries SH1106 at 0x3C  (your display)
 *  3. Tries SH1106 at 0x3D  (alternate address)
 *  4. Tries SSD1306 at 0x3C (different chip)
 *  5. Tries SSD1306 at 0x3D
 *  6. Tries slow I2C speed (100kHz instead of 400kHz)
 *  7. Tries with contrast = 255
 *  8. Draws filled box + text — most visible test
 *
 *  Library needed: U8g2 by oliver
 */

#include <Wire.h>
#include <U8g2lib.h>

// ── Pins ──────────────────────────────────────────────────
#define SDA_PIN 21
#define SCL_PIN 22

// ── All 4 possible OLED constructors ──────────────────────
U8G2_SH1106_128X64_NONAME_F_HW_I2C  sh_3c(U8G2_R0, U8X8_PIN_NONE);
U8G2_SH1106_128X64_NONAME_F_HW_I2C  sh_3d(U8G2_R0, U8X8_PIN_NONE);
U8G2_SSD1306_128X64_NONAME_F_HW_I2C ss_3c(U8G2_R0, U8X8_PIN_NONE);
U8G2_SSD1306_128X64_NONAME_F_HW_I2C ss_3d(U8G2_R0, U8X8_PIN_NONE);

// ── Draw the most visible test pattern ────────────────────
void drawTest(U8G2 &u, const char* label) {
  u.clearBuffer();

  // Big filled rectangle — impossible to miss
  u.setDrawColor(1);
  u.drawBox(0, 0, 128, 20);

  // White text on black bar
  u.setDrawColor(0);
  u.setFont(u8g2_font_7x13B_tr);
  u.drawStr(4, 15, "OLED WORKS!");

  // Black text below
  u.setDrawColor(1);
  u.setFont(u8g2_font_6x10_tr);
  u.drawStr(0, 34, label);
  u.drawStr(0, 48, "KidGuard v3.3");
  u.drawStr(0, 62, "SDA=21  SCL=22");

  u.sendBuffer();
}

// ── Try one constructor ────────────────────────────────────
bool tryOLED(U8G2 &u, uint8_t addr, const char* name) {
  Serial.printf("  Trying %-22s ... ", name);

  // Check device is present at this address
  Wire.beginTransmission(addr);
  if (Wire.endTransmission() != 0) {
    Serial.println("no device at this address");
    return false;
  }

  // Set address and try begin()
  u.setI2CAddress(addr << 1);
  if (!u.begin()) {
    Serial.println("begin() failed");
    return false;
  }

  // Max contrast
  u.setContrast(255);

  // Draw test
  drawTest(u, name);
  Serial.println("SUCCESS ← use this one");
  return true;
}

void setup() {
  Serial.begin(115200);
  delay(1000);

  Serial.println();
  Serial.println("╔══════════════════════════════════════════╗");
  Serial.println("║   KidGuard OLED Blank Screen Diagnostic  ║");
  Serial.println("╚══════════════════════════════════════════╝");
  Serial.println();

  // ── Step 1: I2C scan at 100kHz (slow = more reliable) ──
  Serial.println("Step 1: I2C scan at 100kHz...");
  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(100000);   // slow speed for diagnosis
  delay(200);

  int found = 0;
  for (uint8_t addr = 1; addr < 127; addr++) {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0) {
      found++;
      Serial.printf("  Found device at 0x%02X (%d)", addr, addr);
      if (addr == 0x3C) Serial.print("  ← OLED (0x3C)");
      if (addr == 0x3D) Serial.print("  ← OLED (0x3D)");
      if (addr == 0x57) Serial.print("  ← MAX30102");
      if (addr == 0x68) Serial.print("  ← MPU6050");
      if (addr == 0x69) Serial.print("  ← MPU6050 (AD0=H)");
      Serial.println();
    }
  }

  if (found == 0) {
    Serial.println();
    Serial.println("  *** NO I2C DEVICES FOUND ***");
    Serial.println();
    Serial.println("  Check wiring:");
    Serial.println("    OLED SDA  →  ESP32 GPIO 21");
    Serial.println("    OLED SCL  →  ESP32 GPIO 22");
    Serial.println("    OLED VCC  →  ESP32 3.3V  (NOT 5V!)");
    Serial.println("    OLED GND  →  ESP32 GND");
    Serial.println();
    Serial.println("  If still nothing:");
    Serial.println("    Add 4.7kΩ resistor: SDA → 3.3V");
    Serial.println("    Add 4.7kΩ resistor: SCL → 3.3V");
    return;
  }
  Serial.printf("  Total: %d device(s) found\n\n", found);

  // ── Step 2: Try all 4 OLED configs ────────────────────
  Serial.println("Step 2: Trying all OLED configurations...");
  bool ok = false;

  if (!ok) ok = tryOLED(sh_3c, 0x3C, "SH1106  @ 0x3C");
  if (!ok) { delay(1000); ok = tryOLED(sh_3d, 0x3D, "SH1106  @ 0x3D"); }
  if (!ok) { delay(1000); ok = tryOLED(ss_3c, 0x3C, "SSD1306 @ 0x3C"); }
  if (!ok) { delay(1000); ok = tryOLED(ss_3d, 0x3D, "SSD1306 @ 0x3D"); }

  Serial.println();
  if (ok) {
    Serial.println("╔══════════════════════════════════════════╗");
    Serial.println("║  OLED IS WORKING!                        ║");
    Serial.println("║  Note which config worked above.         ║");
    Serial.println("║  Now upload esp32_band.ino               ║");
    Serial.println("╚══════════════════════════════════════════╝");
  } else {
    Serial.println("╔══════════════════════════════════════════╗");
    Serial.println("║  OLED STILL NOT WORKING                  ║");
    Serial.println("╠══════════════════════════════════════════╣");
    Serial.println("║  Most likely causes:                     ║");
    Serial.println("║  1. VCC connected to 5V — use 3.3V only  ║");
    Serial.println("║  2. SDA/SCL swapped — check again        ║");
    Serial.println("║  3. Loose/broken wire                    ║");
    Serial.println("║  4. OLED module is damaged               ║");
    Serial.println("║  5. Missing pull-up resistors            ║");
    Serial.println("║     Add 4.7kΩ: SDA→3.3V, SCL→3.3V       ║");
    Serial.println("╚══════════════════════════════════════════╝");
  }
}

void loop() {
  // Nothing — check Serial Monitor output
  delay(5000);
}
