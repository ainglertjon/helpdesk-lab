---
id: ASTP2-IFU
title: AST-Prime 2 Instructions for Use
revision: C
effective: 2026-04-01
products: [id_ast]
models: [AST-Prime 2]
audience: customer
---

FICTIONAL DOCUMENT for Helpdesk Lab. Tarnwell Diagnostics and the AST-Prime 2 do not exist.

## 1 Intended use

The AST-Prime 2 is an automated in vitro diagnostic system that determines the minimum inhibitory concentration (MIC) of antimicrobial agents for pure bacterial isolates grown on solid media. It is used with Tarnwell AST-Prime panels by trained laboratory personnel. Results are an aid to clinicians selecting antimicrobial therapy and must be interpreted together with other clinical and laboratory findings. For prescription use only.

## 2 Principle

A standardized suspension of the isolate is added to a panel containing antimicrobial agents in doubling dilutions. The instrument incubates the panel at 35 ± 1 °C and reads growth optically in each well every 20 minutes. The MIC is the lowest concentration with no detectable growth when the growth control well reaches its threshold. Typical time to result is 6 to 16 hours, with a median of 9.5 hours.

## 3 Specimen and inoculum requirements

- Use a pure culture, 18 to 24 hours old, from non-selective agar. Mixed cultures give invalid results.
- Prepare a suspension equal to a 0.5 McFarland standard (acceptable range 0.4 to 0.6) using a calibrated nephelometer. The instrument rejects panels whose growth control shows an inoculum outside this range (error E-305).
- Inoculate the panel within 15 minutes of preparing the suspension and load it into the instrument within 30 minutes of inoculation.
- Store unopened panels at 2 to 25 °C. Do not use panels after the expiry date on the pouch.

## 4 Quality control

### 4.1 QC strains

Test the following reference strains with each new panel lot and at the routine QC frequency: *Escherichia coli* ATCC 25922, *Pseudomonas aeruginosa* ATCC 27853, *Staphylococcus aureus* ATCC 29213 and *Enterococcus faecalis* ATCC 29212. Expected ranges are printed on the panel lot certificate.

### 4.2 QC frequency

Run QC daily on each day patient testing is performed. A laboratory may move to weekly QC after it documents acceptable performance over a period defined in its own quality control plan (for example 20 or 30 consecutive test days). The laboratory director is responsible for that decision.

### 4.3 QC out of range

If a QC result is out of range, do not report patient results for the affected antimicrobial agent obtained since the last acceptable QC until the cause is investigated. Repeat the QC with a fresh subculture. If the repeat is in range and the cause is identified as a one-off error, resume testing. If it remains out of range, contact Tarnwell Technical Support.

## 5 Interpretation and reporting

Interpretive categories (S, I or SDD, R) are assigned from the breakpoint table the laboratory selects in the software. The laboratory is responsible for keeping breakpoints current. Results flagged with a review indicator (for example "!" for an unexpected resistance phenotype) must be reviewed by a qualified person before release.

## 6 Limitations

- Performance has not been established for anaerobes, fastidious organisms such as *Haemophilus* and *Streptococcus pneumoniae*, or direct-from-specimen testing.
- Piperacillin-tazobactam with *E. coli* and *K. pneumoniae* on panels GN-14 and GN-15: on firmware versions 4.1.0 to 4.1.3 the instrument may report a susceptible MIC for isolates whose reference MIC is one to two dilutions higher. This is corrected in firmware 4.2.0. See Field Safety Notice FSN-2026-03.
- Results for colistin are not interpretable on this system and are hidden by default.
- Heteroresistant populations may not be detected.

## 7 Warnings and precautions

- Handle all specimens and panels as potentially infectious. Dispose of used panels as biohazardous waste.
- Do not open the incubation compartment while a panel is reading except as directed by the software.
- Only Tarnwell-trained service engineers may remove the rear or side covers.
- After an interruption of incubation longer than 30 minutes (for example a power loss), results for the affected panels are invalid. See the Operator Manual, section 6.

## 8 Performance characteristics (summary)

In a multi-site study against broth microdilution reference testing, overall essential agreement (within ±1 doubling dilution) was 96.8% and categorical agreement was 95.1%. Very major error rate was 1.2% and major error rate 0.9%. Performance by drug and organism group is listed in the Performance Supplement ASTP2-PS.

## 9 Symbols and contact

Manufacturer: Tarnwell Diagnostics (fictional). Technical support: +1 555 0100, support@tarnwell.example.
