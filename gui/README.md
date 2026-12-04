# Browser dashboard

Dashboard for the project, built with HTML, CSS, JavaScript, Vite, and MQTT.js

The current prototype displays real sensor readings for two output AC lines:
- Voltage (RMS)
- Current (RMS)
- Frequency
- Power Factor
- Phase Angle
- Power (apparent, active and reactive)
- Voltage Waveform
- Current Waveform

## Requirements

- npm
- Connection to the MQTT broker
- An MQTT subscriber publishing live measurements

## Install and run

```sh
npm install
npm run dev
```

## Measurement format

Measurements are published on topics `telemetry/ch1` and `telemetry/ch2` using the following JSON format:

```json
{
  "vrms": 0.0,
  "irms": 0.0,
  "p": 0.0,
  "q": 0.0,
  "s": 0.0,
  "pf": 0.0,
  "angle": 0.0,
  "freq": 0.0,
  "waveform": [[0.0,1.1,2.2],[0.0,1.1,2.2]]
}
```
