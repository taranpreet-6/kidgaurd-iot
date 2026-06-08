# KidGuard Band — Complete Wiring Guide

## ESP32 Pin Reference (30-pin ESP32 DevKit)

```
                    ┌─────────────────┐
               3.3V │ 3V3         GND │ GND
                EN  │ EN          IO23│
               IO36 │ VP          IO22│ ← SCL (I2C Clock)
               IO39 │ VN          IO1 │
               IO34 │ IO34        IO3 │
               IO35 │ IO35        IO21│ ← SDA (I2C Data)
               IO32 │ IO32        GND │
               IO33 │ IO33        IO19│
               IO25 │ IO25        IO18│
               IO26 │ IO26        IO5 │
               IO27 │ IO27        IO17│
               IO14 │ IO14        IO16│
               IO12 │ IO12        IO4 │
                GND │ GND         IO0 │
               IO13 │ IO13        IO2 │
               IO9  │ D2          IO15│
               IO10 │ D3          D1  │
               IO11 │ CMD         D0  │
                5V  │ 5V          CLK │
                    └─────────────────┘
```

---

## All 3 Devices Share the SAME 4 Wires (I2C Bus)

```
ESP32 Pin    →   OLED    MAX30102   MPU6050
─────────────────────────────────────────────
GPIO 21 (SDA)→   SDA     SDA        SDA
GPIO 22 (SCL)→   SCL     SCL        SCL
3.3V         →   VCC     VCC        VCC
GND          →   GND     GND        GND
```

> ⚠️ ALL devices connect to the SAME 4 wires in parallel.
> ⚠️ VCC must be 3.3V — NOT 5V (will damage OLED and MAX30102)

---

## Device 1 — SH1106 OLED (128x64)

```
OLED Pin    →   ESP32 Pin
──────────────────────────
GND         →   GND
VCC         →   3.3V  ← NOT 5V!
SCL (CLK)   →   GPIO 22
SDA (DATA)  →   GPIO 21
```

**I2C Address:** `0x3C` (most common) or `0x3D`

```
Physical connection:
  OLED                ESP32
  ┌──────┐            ┌──────┐
  │ GND  │────────────│ GND  │
  │ VCC  │────────────│ 3.3V │
  │ SCL  │────────────│ IO22 │
  │ SDA  │────────────│ IO21 │
  └──────┘            └──────┘
```

---

## Device 2 — MAX30102 (Heart Rate + SpO2)

```
MAX30102 Pin →   ESP32 Pin
───────────────────────────
GND          →   GND
VIN (3.3V)   →   3.3V  ← NOT 5V!
SCL          →   GPIO 22
SDA          →   GPIO 21
INT          →   (not connected — optional)
```

**I2C Address:** `0x57` (fixed, cannot change)

```
Physical connection:
  MAX30102            ESP32
  ┌──────┐            ┌──────┐
  │ GND  │────────────│ GND  │
  │ VIN  │────────────│ 3.3V │
  │ SCL  │────────────│ IO22 │
  │ SDA  │────────────│ IO21 │
  │ INT  │  (leave unconnected)
  └──────┘            └──────┘
```

---

## Device 3 — MPU6050 (Accelerometer + Gyroscope)

```
MPU6050 Pin  →   ESP32 Pin
───────────────────────────
GND          →   GND
VCC          →   3.3V  ← NOT 5V!
SCL          →   GPIO 22
SDA          →   GPIO 21
AD0          →   GND   ← sets address to 0x68
INT          →   (not connected — optional)
XDA          →   (not connected)
XCL          →   (not connected)
```

**I2C Address:** `0x68` (AD0=GND) or `0x69` (AD0=3.3V)

```
Physical connection:
  MPU6050             ESP32
  ┌──────┐            ┌──────┐
  │ GND  │────────────│ GND  │
  │ VCC  │────────────│ 3.3V │
  │ SCL  │────────────│ IO22 │
  │ SDA  │────────────│ IO21 │
  │ AD0  │────────────│ GND  │  ← important!
  └──────┘            └──────┘
```

---

## Complete Wiring Diagram (All 3 Devices)

```
ESP32                OLED        MAX30102    MPU6050
─────                ────        ────────    ───────
3.3V ───────────────► VCC ──────► VIN ──────► VCC
GND  ───────────────► GND ──────► GND ──────► GND
                                              │
                                             AD0 → GND (same GND rail)
GPIO22 (SCL) ───────► SCL ──────► SCL ──────► SCL
GPIO21 (SDA) ───────► SDA ──────► SDA ──────► SDA
```

---

## I2C Address Map

| Device   | Address | Notes              |
|----------|---------|--------------------|
| OLED     | 0x3C    | Most common        |
| OLED     | 0x3D    | If 0x3C not found  |
| MAX30102 | 0x57    | Fixed, always      |
| MPU6050  | 0x68    | AD0 pin → GND      |
| MPU6050  | 0x69    | AD0 pin → 3.3V     |

---

## Common Problems & Fixes

| Problem | Cause | Fix |
|---------|-------|-----|
| OLED blank | VCC = 5V | Change to 3.3V |
| OLED blank | Wrong address | Run oled_test.ino |
| OLED blank | SDA/SCL swapped | Swap GPIO21 and GPIO22 |
| OLED blank | Loose wire | Re-seat all connections |
| No I2C devices | All wires wrong | Check all 4 wires |
| MPU6050 failed | AD0 floating | Connect AD0 to GND |
| MAX30102 failed | VIN = 5V | Change to 3.3V |

---

## Quick Check Before Upload

Run `oled_test.ino` first. Serial Monitor should show:
```
Found device at 0x3C  ← OLED (0x3C)
Found device at 0x57  ← MAX30102
Found device at 0x68  ← MPU6050
Trying SH1106 @ 0x3C  ... SUCCESS
```

If you see this → upload `esp32_band.ino` and everything works.
