#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#include "MAX30105.h"
#include "heartRate.h"
#include "spo2_algorithm.h"

#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>

#include <qrcode.h>

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64

Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);

MAX30105 particleSensor;
Adafruit_MPU6050 mpu;

// MAX30102 Buffers
uint32_t irBuffer[100];
uint32_t redBuffer[100];

int32_t spo2;
int8_t validSPO2;

int32_t heartRate;
int8_t validHeartRate;

// MPU variables
float ax, ay, az;

// Sleep detection
float movementLevel = 0;
float sleepHours = 0;

// AI score
int aiRisk = 0;

// Page system
int currentPage = 0;
unsigned long lastPageSwitch = 0;

//////////////////////////////////////////////////////

void setup() {

  Serial.begin(115200);

  Wire.begin();

  // OLED
  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println("OLED failed");
    while (1);
  }

  display.clearDisplay();
  display.display();

  // MAX30102
  if (!particleSensor.begin(Wire, I2C_SPEED_STANDARD)) {

    display.setCursor(0,0);
    display.println("MAX30102 ERROR");
    display.display();

    while (1);
  }

  particleSensor.setup();
  particleSensor.setPulseAmplitudeRed(0x1F);
  particleSensor.setPulseAmplitudeGreen(0);

  // MPU6050
  if (!mpu.begin()) {

    display.clearDisplay();
    display.setCursor(0,0);
    display.println("MPU6050 ERROR");
    display.display();

    while (1);
  }

  startupScreen();
}

//////////////////////////////////////////////////////

void loop() {

  readMAX30102();
  readMPU6050();

  // AI risk calculation
  aiRisk = map(movementLevel, 0, 20, 10, 100);

  // Auto page switch
  if (millis() - lastPageSwitch > 4000) {

    currentPage++;

    if (currentPage > 4)
      currentPage = 0;

    lastPageSwitch = millis();
  }

  switch (currentPage) {

    case 0:
      pageHeart();
      break;

    case 1:
      pageHealthSleep();
      break;

    case 2:
      pageAIRisk();
      break;

    case 3:
      pageAITips();
      break;

    case 4:
      pageQR();
      break;
  }

  delay(100);
}

//////////////////////////////////////////////////////
// READ MAX30102
//////////////////////////////////////////////////////

void readMAX30102() {

  for (byte i = 0; i < 100; i++) {

    while (particleSensor.available() == false)
      particleSensor.check();

    redBuffer[i] = particleSensor.getRed();
    irBuffer[i] = particleSensor.getIR();

    particleSensor.nextSample();
  }

  maxim_heart_rate_and_oxygen_saturation(
    irBuffer,
    100,
    redBuffer,
    &spo2,
    &validSPO2,
    &heartRate,
    &validHeartRate
  );
}

//////////////////////////////////////////////////////
// READ MPU6050
//////////////////////////////////////////////////////

void readMPU6050() {

  sensors_event_t a, g, temp;

  mpu.getEvent(&a, &g, &temp);

  ax = a.acceleration.x;
  ay = a.acceleration.y;
  az = a.acceleration.z;

  movementLevel = abs(ax) + abs(ay) + abs(az);

  // Simple sleep estimation
  if (movementLevel < 2) {
    sleepHours += 0.0005;
  }
}

//////////////////////////////////////////////////////
// PAGE 1 HEART + SPO2
//////////////////////////////////////////////////////

void pageHeart() {

  display.clearDisplay();

  display.setTextSize(1);
  display.setCursor(0,0);
  display.println("HFIR HEALTH AI");

  display.drawLine(0,10,128,10,WHITE);

  display.setTextSize(2);

  display.setCursor(0,18);
  display.print("HR:");
  display.print(heartRate);

  display.setCursor(0,42);
  display.print("Sp:");
  display.print(spo2);
  display.print("%");

  // Heart animation
  int pulse = random(3,6);

  display.fillCircle(108, 30, pulse, WHITE);

  display.display();
}

//////////////////////////////////////////////////////
// PAGE 2 HEALTH + SLEEP
//////////////////////////////////////////////////////

void pageHealthSleep() {

  display.clearDisplay();

  int healthScore = map(spo2, 90, 100, 50, 100);

  display.setTextSize(1);

  display.setCursor(0,0);
  display.println("Health & Sleep");

  display.drawLine(0,10,128,10,WHITE);

  // Health
  display.setTextSize(2);

  display.setCursor(8,20);
  display.print(healthScore);

  display.setTextSize(1);

  display.setCursor(12,45);
  display.print("/100");

  // Divider
  display.drawLine(64,12,64,64,WHITE);

  // Sleep
  display.setTextSize(2);

  display.setCursor(75,20);
  display.print(sleepHours,1);

  display.setTextSize(1);

  display.setCursor(78,45);
  display.print("of 8h");

  display.display();
}

//////////////////////////////////////////////////////
// PAGE 3 AI RISK
//////////////////////////////////////////////////////

void pageAIRisk() {

  display.clearDisplay();

  display.setTextSize(1);

  display.setCursor(0,0);
  display.println("Screen Time AI");

  display.drawLine(0,10,128,10,WHITE);

  display.setCursor(0,18);

  display.print("AI Risk:");

  if (aiRisk < 40)
    display.println(" LOW");
  else if (aiRisk < 70)
    display.println(" MID");
  else
    display.println(" HIGH");

  display.setCursor(0,35);

  display.print("Prob:");
  display.print(aiRisk);
  display.println("%");

  // Progress Bar
  display.drawRect(0,50,120,10,WHITE);

  display.fillRect(2,52,aiRisk,6,WHITE);

  display.display();
}

//////////////////////////////////////////////////////
// PAGE 4 AI TIPS
//////////////////////////////////////////////////////

void pageAITips() {

  String tips[4] = {

    "Drink Water",
    "Sleep Early",
    "Walk 10 mins",
    "Reduce Screen"
  };

  int index = (millis()/3000)%4;

  display.clearDisplay();

  display.setTextSize(1);

  display.setCursor(0,0);
  display.println("AI HEALTH TIPS");

  display.drawLine(0,10,128,10,WHITE);

  display.setTextSize(2);

  display.setCursor(5,28);
  display.println(tips[index]);

  display.display();
}

//////////////////////////////////////////////////////
// PAGE 5 QR CODE
//////////////////////////////////////////////////////

void pageQR() {

  display.clearDisplay();

  display.setTextSize(1);

  display.setCursor(0,0);
  display.println("Scan Full Report");

  QRCode qrcode;

  uint8_t qrcodeData[qrcode_getBufferSize(3)];

  qrcode_initText(
    &qrcode,
    qrcodeData,
    3,
    ECC_LOW,
    "https://yourwebsite.com/report"
  );

  for (uint8_t y = 0; y < qrcode.size; y++) {

    for (uint8_t x = 0; x < qrcode.size; x++) {

      if (qrcode_getModule(&qrcode, x, y)) {

        display.fillRect(
          x * 2 + 40,
          y * 2 + 18,
          2,
          2,
          WHITE
        );
      }
    }
  }

  display.display();
}

//////////////////////////////////////////////////////
// STARTUP SCREEN
//////////////////////////////////////////////////////

void startupScreen() {

  display.clearDisplay();

  display.setTextSize(2);

  display.setCursor(15,20);
  display.println("HFIR AI");

  display.setTextSize(1);

  display.setCursor(20,48);
  display.println("Health Monitor");

  display.display();

  delay(2500);
}