/*
 * KidGuard Band v10.1 — Fixed real-time AI display
 * REQUIRED LIBRARIES:
 *   ArduinoJson, U8g2, MPU6050 (Electronic Cats), SparkFun MAX3010x
 */

#include <WiFi.h>
#include <WebServer.h>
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

// ═══ CONFIG — change only these 3 lines ════════════════════
const char* SSID      = "taran";
const char* PASS      = "taran123";
const char* HOST      = "172.20.10.2";  // your laptop IP
// ═══════════════════════════════════════════════════════════

const int PORT_BACK  = 5000;
const int PORT_FRONT = 5173;

WebServer server(80);
#define SDA_PIN 21
#define SCL_PIN 22

char urlData[80];
char urlSummary[100];
char urlFrontend[50];

U8G2_SH1106_128X64_NONAME_F_HW_I2C u8(U8G2_R0, U8X8_PIN_NONE);
MPU6050  mpu;
MAX30105 max30;

bool oledOK=false, mpuOK=false, maxOK=false, wifiOK=false;

float aX=0,aY=0,aZ=9.8,gX=0,gY=0,gZ=0;

const byte RATE_SIZE=4;
byte  hrBuf[RATE_SIZE]={0};
byte  hrIdx=0;
long  lastBeat=0;
int   HR=0,SpO2=0;
bool  finger=false;
long  lastIR=0,lastRed=0;

int   aiHealth=50,aiProb=0,aiScreenMin=0;
float aiSleep=0.0f;
char  aiStatus[9]="WAIT";
char  aiSleepSt[8]="NO";
char  aiTip[80]="Connecting...";
bool  aiReceived=false;

int sends=0,fails=0;
unsigned long tSend=0,tAI=0,tOled=0,tSlide=0;
byte slide=0;

void splash(const char* a,const char* b=""){
  if(!oledOK)return;
  u8.clearBuffer();
  u8.setFont(u8g2_font_logisoso16_tr); u8.drawStr(10,20,"KidGuard");
  u8.setFont(u8g2_font_7x13B_tr);     u8.drawStr(0,40,a);
  u8.setFont(u8g2_font_6x10_tr);      u8.drawStr(0,56,b);
  u8.sendBuffer();
}

void drawQR(){
  if(!oledOK)return;

  // Build the URL to encode
  char qrUrl[50];
  snprintf(qrUrl, sizeof(qrUrl), "http://%s:%d", HOST, PORT_FRONT);

  QRCode qr;
  uint8_t buf[qrcode_getBufferSize(3)];
  qrcode_initText(&qr, buf, 3, ECC_LOW, qrUrl);

  u8.clearBuffer();

  // Title
  u8.setFont(u8g2_font_6x10_tr);
  u8.drawStr(0, 8, "Scan: Dashboard");

  // QR code — centered, 2x2 pixels per module
  int qrPixels = qr.size * 2;          // total pixel width of QR
  int offsetX  = (128 - qrPixels) / 2; // center horizontally
  int offsetY  = 11;                   // below title

  for(uint8_t y=0; y<qr.size; y++)
    for(uint8_t x=0; x<qr.size; x++)
      if(qrcode_getModule(&qr,x,y))
        u8.drawBox(offsetX + x*2, offsetY + y*2, 2, 2);

  // URL at bottom — shortened for readability
  u8.setFont(u8g2_font_4x6_tr);
  u8.drawStr(0, 63, qrUrl);

  u8.sendBuffer();
}

void drawVitals(){
  if(!oledOK)return;
  u8.clearBuffer();
  u8.setFont(u8g2_font_7x13B_tr); u8.drawStr(0,12,"KidGuard");
  u8.setFont(u8g2_font_5x7_tr);
  u8.drawStr(84,12,wifiOK?"WiFi:OK":"No WiFi");
  u8.drawHLine(0,14,128);
  u8.setFont(u8g2_font_5x7_tr); u8.drawStr(0,26,"Heart Rate");
  u8.setFont(u8g2_font_logisoso16_tr);
  if(finger&&HR>0){char b[8];snprintf(b,8,"%d",HR);u8.drawStr(0,46,b);u8.setFont(u8g2_font_5x7_tr);u8.drawStr(0,56,"bpm");}
  else{u8.drawStr(0,46,"--");u8.setFont(u8g2_font_5x7_tr);u8.drawStr(0,56,finger?"calc...":"no finger");}
  u8.drawVLine(68,14,50);
  u8.setFont(u8g2_font_5x7_tr); u8.drawStr(72,26,"SpO2");
  u8.setFont(u8g2_font_logisoso16_tr);
  if(finger&&SpO2>0){char b[8];snprintf(b,8,"%d%%",SpO2);u8.drawStr(72,46,b);}
  else u8.drawStr(72,46,"--%");
  u8.setFont(u8g2_font_5x7_tr); u8.drawStr(72,56,"oxygen");
  u8.drawHLine(0,57,128);
  u8.setFont(u8g2_font_4x6_tr);
  char foot[32];
  snprintf(foot,32,fails>0?"ok:%d fl:%d az:%.1f":"sends:%d az:%.2f",sends,fails>0?fails:0,aZ);
  u8.drawStr(0,64,foot);
  u8.sendBuffer();
}

void drawHealth(){
  if(!oledOK)return;
  u8.clearBuffer();
  u8.setFont(u8g2_font_7x13B_tr); u8.drawStr(0,12,"Health & Sleep");
  u8.drawHLine(0,14,128);
  u8.setFont(u8g2_font_5x7_tr); u8.drawStr(0,26,"Health");
  u8.setFont(u8g2_font_logisoso16_tr);
  char hs[8];snprintf(hs,8,"%d",aiHealth);u8.drawStr(0,46,hs);
  u8.setFont(u8g2_font_5x7_tr); u8.drawStr(0,56,"/100");
  u8.setFont(u8g2_font_4x6_tr);
  u8.drawStr(0,64,aiHealth>70?"Healthy":aiHealth>40?"Moderate":"At Risk");
  u8.drawVLine(68,14,50);
  u8.setFont(u8g2_font_5x7_tr); u8.drawStr(72,26,"Sleep");
  u8.setFont(u8g2_font_logisoso16_tr);
  char sl[10];snprintf(sl,10,"%.1fh",aiSleep);u8.drawStr(72,46,sl);
  u8.setFont(u8g2_font_5x7_tr); u8.drawStr(72,56,"of 8h");
  u8.setFont(u8g2_font_4x6_tr); u8.drawStr(72,64,aiSleepSt);
  u8.sendBuffer();
}

void drawScreenTime(){
  if(!oledOK)return;
  u8.clearBuffer();
  u8.setFont(u8g2_font_7x13B_tr); u8.drawStr(0,12,"Screen Time AI");
  u8.drawHLine(0,14,128);
  u8.setFont(u8g2_font_5x7_tr); u8.drawStr(0,26,"AI Risk:");
  u8.setFont(u8g2_font_7x13B_tr); u8.drawStr(0,42,aiStatus);
  u8.drawVLine(68,14,50);
  u8.setFont(u8g2_font_5x7_tr); u8.drawStr(72,26,"Prob:");
  u8.setFont(u8g2_font_logisoso16_tr);
  if(aiReceived){char pb[8];snprintf(pb,8,"%d%%",aiProb);u8.drawStr(72,44,pb);}
  else{u8.drawStr(72,44,"--");u8.setFont(u8g2_font_5x7_tr);u8.drawStr(72,55,"loading");}
  u8.drawHLine(0,55,128);
  u8.setFont(u8g2_font_4x6_tr);
  if(aiReceived){char f[32];snprintf(f,32,"Today: %d min",aiScreenMin);u8.drawStr(0,63,f);}
  else{char f[32];snprintf(f,32,"ok:%d fail:%d",sends,fails);u8.drawStr(0,63,f);}
  u8.sendBuffer();
}

void drawTip(){
  if(!oledOK)return;
  u8.clearBuffer();
  u8.setFont(u8g2_font_7x13B_tr); u8.drawStr(0,12,"AI Tip");
  u8.drawHLine(0,14,128);
  char t[80];strncpy(t,aiTip,79);t[79]=0;
  char L1[22]={0},L2[22]={0},L3[22]={0};
  int len=strlen(t),li=0,ci=0,ws=0;
  for(int i=0;i<=len&&li<3;i++){
    if(t[i]==' '||t[i]=='\0'){
      int wl=i-ws;
      if(ci+wl>21){li++;ci=0;if(li>=3)break;}
      if(ci>0){(li==0?L1:li==1?L2:L3)[ci++]=' ';}
      strncpy((li==0?L1:li==1?L2:L3)+ci,t+ws,wl);
      ci+=wl;ws=i+1;
    }
  }
  u8.setFont(u8g2_font_6x10_tr);
  if(L1[0])u8.drawStr(0,28,L1);
  if(L2[0])u8.drawStr(0,40,L2);
  if(L3[0])u8.drawStr(0,52,L3);
  u8.drawHLine(0,55,128);
  u8.setFont(u8g2_font_4x6_tr);
  u8.drawStr(0,63,wifiOK?urlFrontend:"No WiFi");
  u8.sendBuffer();
}

void handleData(){
  StaticJsonDocument<256> doc;
  doc["deviceId"]="band001";
  doc["accelX"]=aX;doc["accelY"]=aY;doc["accelZ"]=aZ;
  doc["gyroX"]=gX;doc["gyroY"]=gY;doc["gyroZ"]=gZ;
  doc["heartRate"]=HR;doc["spO2"]=SpO2;
  doc["ir"]=lastIR;doc["finger"]=finger;
  String out;serializeJson(doc,out);
  server.sendHeader("Access-Control-Allow-Origin","*");
  server.send(200,"application/json",out);
}

void postData(){
  StaticJsonDocument<256> doc;
  doc["deviceId"]="band001";
  doc["accelX"]=aX;doc["accelY"]=aY;doc["accelZ"]=aZ;
  doc["gyroX"]=gX;doc["gyroY"]=gY;doc["gyroZ"]=gZ;
  if(HR>0)doc["heartRate"]=HR; else doc["heartRate"]=nullptr;
  if(SpO2>0)doc["spO2"]=SpO2; else doc["spO2"]=nullptr;
  String body;serializeJson(doc,body);
  HTTPClient h;
  h.begin(urlData);
  h.addHeader("Content-Type","application/json");
  h.setTimeout(5000);
  int code=h.POST(body);
  h.end();
  sends++;
  if(code==200||code==201)
    Serial.printf("%6lu HR=%-3d SpO2=%d%% aZ=%.2f #%d\n",millis()/1000,HR,SpO2,aZ,sends);
  else{fails++;Serial.printf("%6lu POST ERR %d fail#%d\n",millis()/1000,code,fails);}
}

void fetchAI(){
  if(!wifiOK){Serial.println("[AI] skip no WiFi");return;}
  Serial.printf("[AI] GET %s\n",urlSummary);
  HTTPClient h;
  h.begin(urlSummary);
  h.setTimeout(8000);
  int code=h.GET();
  Serial.printf("[AI] HTTP %d\n",code);
  if(code!=200){h.end();return;}
  String raw=h.getString();
  h.end();
  Serial.printf("[AI] %s\n",raw.c_str());
  StaticJsonDocument<512> doc;
  if(deserializeJson(doc,raw)){Serial.println("[AI] parse err");return;}
  const char* sc=doc["sc"]|"WAIT";
  int pr=doc["pr"]|0;
  int hs=doc["hs"]|50;
  float sl=doc["sl"]|0.0f;
  const char* ss=doc["ss"]|"NO";
  int sm=doc["sm"]|0;
  const char* tip=doc["tip"]|"Stay healthy!";
  bool isReal=(strcmp(sc,"UNKNOWN")!=0&&strcmp(sc,"WAIT")!=0)||pr>0;
  if(isReal){
    aiProb=pr;aiHealth=hs;aiSleep=sl;aiScreenMin=sm;
    strncpy(aiStatus,sc,8);aiStatus[8]='\0';
    strncpy(aiSleepSt,ss,7);aiSleepSt[7]='\0';
    strncpy(aiTip,tip,79);aiTip[79]='\0';
    aiReceived=true;
    Serial.printf("[AI] OK status=%s prob=%d%%\n",aiStatus,aiProb);
  } else {
    strncpy(aiStatus,"WAIT",8);aiStatus[8]='\0';
    Serial.printf("[AI] no data yet sc=%s pr=%d\n",sc,pr);
  }
}

void setup(){
  setCpuFrequencyMhz(80);
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG,0);
  Serial.begin(115200);
  delay(500);
  Serial.println("\n========= KidGuard v10.1 =========");

  snprintf(urlData,sizeof(urlData),"http://%s:%d/data",HOST,PORT_BACK);
  snprintf(urlSummary,sizeof(urlSummary),"http://%s:%d/api/sensor/band-summary/band001",HOST,PORT_BACK);
  snprintf(urlFrontend,sizeof(urlFrontend),"http://%s:%d",HOST,PORT_FRONT);
  Serial.printf("POST → %s\n",urlData);
  Serial.printf("AI   → %s\n",urlSummary);

  Wire.begin(SDA_PIN,SCL_PIN);Wire.setClock(400000);delay(100);

  Serial.print("[OLED] ");
  oledOK=u8.begin();Serial.println(oledOK?"OK":"FAIL");
  if(oledOK){u8.setContrast(200);splash("Starting...","v10.1");}
  delay(600);

  Serial.print("[MPU6050] ");
  mpu.initialize();
  if(mpu.testConnection()){mpuOK=true;Serial.println("OK @0x68");}
  else{MPU6050 m2(0x69);m2.initialize();if(m2.testConnection()){mpu=m2;mpuOK=true;Serial.println("OK @0x69");}else Serial.println("FAIL");}

  Serial.print("[MAX30102] ");
  if(max30.begin(Wire,I2C_SPEED_FAST)){
    max30.setup(60,4,2,400,411,4096);
    max30.setPulseAmplitudeRed(0x3F);max30.setPulseAmplitudeIR(0x3F);max30.setPulseAmplitudeGreen(0);
    maxOK=true;Serial.println("OK");
  }else Serial.println("FAIL");

  // ── WiFi — DHCP only, no static IP ──────────────────────
  if(oledOK)splash("WiFi...",SSID);
  WiFi.disconnect(true);
  delay(500);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.persistent(false);
  WiFi.setTxPower(WIFI_POWER_11dBm);
  WiFi.begin(SSID,PASS);

  Serial.printf("[WiFi] connecting to '%s' ",SSID);
  for(int t=0;WiFi.status()!=WL_CONNECTED&&t<40;t++){delay(500);Serial.print(".");}
  Serial.println();

  if(WiFi.status()==WL_CONNECTED){
    wifiOK=true;
    Serial.printf("[WiFi] OK  IP=%s\n",WiFi.localIP().toString().c_str());
    if(oledOK){char ip[20];WiFi.localIP().toString().toCharArray(ip,20);splash("WiFi OK!",ip);}
    delay(800);
    server.on("/data",HTTP_GET,handleData);
    server.begin();

    // Send 3 readings first so backend has data for AI
    Serial.println("[INIT] seeding 3 readings...");
    for(int i=0;i<3;i++){postData();delay(1100);}
    fetchAI();
    tAI   = millis();
    tSend = millis();
    slide = 0;          // start on QR slide
    tSlide= millis();   // reset slide timerelse{
    Serial.println("[WiFi] FAILED — turn on hotspot 'taran'");
    if(oledOK)splash("WiFi FAILED","turn on hotspot");
    delay(2000);
  }

  Serial.printf("[OK] OLED:%s MPU:%s MAX:%s WiFi:%s AI:%s\n",
    oledOK?"Y":"N",mpuOK?"Y":"N",maxOK?"Y":"N",wifiOK?"Y":"N",aiReceived?"YES":"NO");
}

void loop(){
  unsigned long now=millis();
  if(wifiOK)server.handleClient();

  static unsigned long tRecon=0;
  if(WiFi.status()!=WL_CONNECTED){
    wifiOK=false;
    if(now-tRecon>10000){
      tRecon=now;
      WiFi.disconnect();delay(500);
      WiFi.begin(SSID,PASS);delay(8000);
      if(WiFi.status()==WL_CONNECTED){
        wifiOK=true;
        server.on("/data",HTTP_GET,handleData);
        server.begin();
        Serial.printf("[WiFi] back IP=%s\n",WiFi.localIP().toString().c_str());
      }
    }
  }

  if(mpuOK){
    int16_t ax,ay,az,gx,gy,gz;
    mpu.getMotion6(&ax,&ay,&az,&gx,&gy,&gz);
    aX=(ax/16384.0f)*9.80665f;aY=(ay/16384.0f)*9.80665f;aZ=(az/16384.0f)*9.80665f;
    gX=gx/131.0f;gY=gy/131.0f;gZ=gz/131.0f;
  }

  if(maxOK){
    while(max30.available()){lastIR=max30.getFIFOIR();lastRed=max30.getFIFORed();max30.nextSample();}
    finger=(lastIR>50000);
    if(!finger){HR=0;SpO2=0;}
    else{
      if(checkForBeat(lastIR)){
        long d=millis()-lastBeat;lastBeat=millis();
        float bpm=60000.0f/d;
        if(bpm>30&&bpm<220){hrBuf[hrIdx%RATE_SIZE]=(byte)bpm;hrIdx++;long s=0;for(byte i=0;i<RATE_SIZE;i++)s+=hrBuf[i];HR=s/RATE_SIZE;}
      }
      if(lastRed>10000&&lastIR>10000){float r=(float)lastRed/(float)lastIR;SpO2=constrain((int)(110.0f-25.0f*r),88,100);}
    }
  }

  if(wifiOK&&now-tSend>=1000){tSend=now;postData();}

  {
    unsigned long iv=aiReceived?30000UL:5000UL;
    if(now-tAI>=iv){tAI=now;fetchAI();}
  }

  if(now-tOled>=300){
    tOled=now;
    // First 8s after boot: show QR immediately
    if(now < 8000UL){
      drawQR();
    } else {
      // Cycle: QR(6s) → Vitals(4s) → Health(4s) → ScreenTime(4s) → Tip(4s)
      static unsigned long slideDurations[] = {6000, 4000, 4000, 4000, 4000};
      if(now - tSlide >= slideDurations[slide]){
        tSlide = now;
        slide = (slide + 1) % 5;
      }
      switch(slide){
        case 0: drawQR();         break;
        case 1: drawVitals();     break;
        case 2: drawHealth();     break;
        case 3: drawScreenTime(); break;
        case 4: drawTip();        break;
      }
    }
  }
  delay(5);
}
