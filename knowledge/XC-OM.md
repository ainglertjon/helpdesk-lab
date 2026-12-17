---
id: XC-OM
title: Xerocult XC-240 / XC-480 Blood Culture System Operator Manual
revision: H
effective: 2026-02-01
products: [blood_culture]
models: [XC-240, XC-480]
audience: customer
---

FICTIONAL DOCUMENT for Helpdesk Lab. Xerolab Diagnostics and the Xerocult XC-240 / XC-480 do not exist.

## 1 System overview

The XC-240 and XC-480 incubate blood culture bottles at 35 to 37 °C, rock them continuously and read a colorimetric CO2 sensor in each bottle every 10 minutes. The XC-240 holds 240 bottles in four drawers. The XC-480 holds 480 bottles in eight drawers. Both use the same software (current version 3.6).

## 2 Bottles and specimen collection

- Use Xerolab aerobic (blue cap) and anaerobic (purple cap) bottles.
- The recommended blood volume for adults is 8 to 10 mL per bottle. Lower volumes reduce the chance of detecting bacteremia.
- Load bottles as soon as possible after collection. Bottles held at room temperature for more than 24 hours before loading may give late or false-negative results.

## 3 Protocol and time to detection

The default protocol is 5 days. Bottles with no growth at the end of the protocol are reported negative.

In internal seeded-bottle studies the median time to detection (TTD) was 14 hours and 95% of seeded bottles flagged positive within 48 hours. TTD depends on the organism, the blood volume, antibiotics in the patient's blood and how long the bottle waited before loading. A long TTD by itself does not mean the instrument is faulty.

## 4 Investigating a late positive

When a customer asks whether a TTD is "within specification":
1. Export the bottle's growth curve: Bottle > Details > Export curve. The export includes the load time, collection time if entered, and every sensor reading.
2. Check the gap between collection and loading (section 2), the blood volume and the organism.
3. Check the drawer's temperature log for alarm A-21 during the incubation.
4. If the growth curve shows readings that are missing or flat for more than 2 hours while the drawer was closed, contact Technical Support.

There is no single TTD specification for an individual bottle. Section 3 gives study performance, not a guarantee for each bottle.

## 5 Alarms

### 5.1 A-21 Drawer temperature out of range

A drawer is outside 35 to 37 °C for more than 15 minutes. Keep the drawer closed and check the room temperature. Bottles in the drawer continue to be read. Persistent alarms need Technical Support.

### 5.2 A-35 Drawer open too long

A drawer has been open more than 2 minutes. Readings for that drawer pause until it is closed.

### 5.3 A-50 Bottle status unknown

Shown after a power loss for bottles whose last reading was more than 60 minutes before the restart. Re-scan the bottle when prompted; its incubation continues with a gap in the curve.

## 6 Capacity expansion

A XC-240 can be expanded to 480 bottles with the XE-240 expansion module. It requires software 3.4 or later and is installed by Xerolab service in about 4 hours. The XC-480 cannot be expanded further. Contact your Xerolab sales representative for a quote.

## 7 Maintenance

| Interval | Task | Who |
|---|---|---|
| Weekly | Wipe drawer interiors with 70% isopropyl alcohol | Operator |
| Monthly | Run the sensor check from Maintenance > Sensor check | Operator |
| Every 12 months | Preventive maintenance and temperature verification | Xerolab service |

## 8 Contacting support

Have the serial number (rear label, or Menu > About), software version, alarm code and an exported log ready: Settings > Service > Export log.
