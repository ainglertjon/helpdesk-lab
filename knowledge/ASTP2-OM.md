---
id: ASTP2-OM
title: AST-Prime 2 Operator Manual
revision: F
effective: 2026-05-15
products: [id_ast]
models: [AST-Prime 2]
audience: customer
---

FICTIONAL DOCUMENT for Helpdesk Lab. Tarnwell Diagnostics and the AST-Prime 2 do not exist.

## 1 System overview

The AST-Prime 2 holds up to 60 panels on an incubation carousel of six racks with ten positions each. An optical read head scans each panel every 20 minutes. The touchscreen software (current firmware 4.2.1) shows panel status, results and alarms. Results can be sent to the laboratory information system (LIS) automatically.

User roles: Operator (load panels, view results), Supervisor (release flagged results, QC reports, settings) and Service (Tarnwell engineers only).

## 2 Startup and shutdown

### 2.1 Daily startup

Switch on at the rear power switch. The self-test takes about 6 minutes and includes carousel homing, temperature check and an optics reference check. Do not load panels until the status bar shows "Ready".

### 2.2 Shutdown

Use Menu > System > Shut down. Never switch off at the rear switch while panels are incubating; this is treated as a power loss.

## 3 Loading panels

Scan the panel barcode, enter or confirm the isolate identification, then place the panel in the position the screen highlights. The panel must be loaded within 30 minutes of inoculation. The drawer must not stay open more than 60 seconds; after that alarm A-07 sounds and incubation of the rack pauses.

## 4 Results

Results appear when the growth control reaches threshold. Flagged results need Supervisor release. Use Results > Panel > History to see every read for a panel, including the growth curve of each well.

## 5 Reports and data export

### 5.1 Monthly QC summary

Go to Reports > QC > Monthly summary, choose the month and the QC strain, then select Export. You can export as PDF or CSV to a USB drive or a network folder set up under Settings > Data export. A Supervisor login is required.

### 5.2 Exporting patient results

Use Reports > Results > Export with a date range. Exports contain patient identifiers; follow your laboratory's data protection policy.

## 6 Power loss and recovery

The instrument has no internal battery. If power is lost:

1. When power returns, the instrument restarts and homes the carousel. If homing fails, error E-104 is shown (see section 7.2).
2. The software records how long incubation was interrupted. For any panel interrupted longer than 30 minutes the result is marked "Invalid - incubation interrupted". Discard these panels and retest from a fresh subculture.
3. Panels interrupted 30 minutes or less continue automatically.
4. Check the incubation temperature reads 35 ± 1 °C before loading new panels.

Tarnwell recommends an uninterruptible power supply (UPS) rated at least 1500 VA.

## 7 Error codes and troubleshooting

### 7.1 Error code ranges

E-1xx: carousel and incubation. E-2xx: optics. E-3xx: panel and inoculum. E-4xx: software and connectivity. A-xx codes are operator alarms (door, drawer, waste).

### 7.2 E-104 Carousel home position not found

Cause: the carousel could not find its home sensor, most often after a power loss or an obstruction.
1. Check the screen for panels reported as out of position.
2. Open the incubation door only when the software says it is safe. Look for a panel that is not fully seated or a foreign object. Reseat or remove it.
3. Run Menu > Maintenance > Carousel > Home.
4. If E-104 returns three times within 24 hours, stop using the instrument and contact Technical Support. Do not attempt to turn the carousel by hand.

### 7.3 E-110 Incubation temperature out of range

Shown when the incubation temperature is outside 35 ± 1.5 °C for more than 10 minutes. Check the room is within 18 to 30 °C and the rear vents are not blocked. Results for panels incubated outside range during the alarm are marked for review. If the alarm persists for more than 1 hour, contact Technical Support.

### 7.4 E-212 Optics reference check failed

The read head could not read the internal reference target within tolerance.
1. Clean the read-head window (section 8.2).
2. Run Menu > Maintenance > Optics > Calibrate with calibration panel CP-2.
3. If calibration fails twice, contact Technical Support. Do not report results read after the failed check until calibration passes.

### 7.5 E-231 Low signal in one or more wells

Usually caused by bubbles, condensation or a scratched panel. Results for affected wells are suppressed. Retest the isolate on a new panel if a required drug is affected.

### 7.6 E-305 Inoculum density out of range

The growth control well shows an inoculum outside the accepted range. Recheck the nephelometer calibration and prepare a fresh 0.5 McFarland suspension.

### 7.7 E-418 LIS connection lost

Results are held in a send queue for up to 72 hours and sent when the connection returns. Check the network cable and ask your LIS administrator to confirm the interface is running. Results can be printed from Results > Panel while the link is down.

### 7.8 A-07 Drawer open too long

Close the drawer. Incubation of the rack resumes automatically.

## 8 Maintenance

### 8.1 Schedule

| Interval | Task | Who |
|---|---|---|
| Daily | Wipe the touchscreen and drawer handles; empty the panel waste bin | Operator |
| Weekly | Clean the read-head window | Operator |
| Monthly | Replace the rear air filter (part AF-20) | Operator |
| Every 12 months | Preventive maintenance and temperature mapping | Tarnwell service |

### 8.2 Cleaning the read-head window

Use Menu > Maintenance > Optics > Park read head. Wipe the window gently with a lint-free swab moistened with 70% isopropyl alcohol, then a dry swab. Do not use bleach or abrasive cleaners on the window.

## 9 Contacting support

Before calling, note the serial number (label on the rear panel and under Menu > About), the firmware version and the error code. Export a service bundle with Menu > Maintenance > Diagnostics > Export service bundle to USB; support may ask you to email it.
