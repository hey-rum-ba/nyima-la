# Nyima La

> **Music build.** This branch is a fork of the live game that adds your own music: YouTube in its own player, and a mode that makes room for Spotify or any other app. The live game is on `main` and does not have it yet.

A 3D driving game that runs in the browser, on a computer or a phone.

**Play it: https://hey-rum-ba.github.io/nyima-la/**

- Two roads: a 15.8 km loop over a high desert pass, and an 11 km loop through a cedar valley
- Three cars that handle differently, with damage, punctures and gears
- Indian road traffic that signals and gives way
- Free drive, races against five rivals, and a time trial with a ghost
- Times of day, rain, snow, and a photo mode
- Keyboard, gamepad and touch, and steering by turning the phone

The menu opens at once. The first visit to a road downloads about 9 MB before you can drive and another 9 MB while you play. After that the files stay in your browser.

## Controls

| Key | Action |
| --- | --- |
| W, S | Accelerate, brake and reverse |
| A, D | Steer |
| Space | Handbrake |
| C | Camera |
| T | Lights |
| F | Horn |
| V | Self-drive |

## Run it on your computer

It has no build step, but it needs a web server: run `python3 -m http.server` in this folder and open http://localhost:8000.

## Credits

Rock, scree, sand and grass textures are scans from [ambientCG](https://ambientcg.com) (CC0). Drawn with [three.js](https://threejs.org) (MIT, see `vendor/three-LICENSE.txt`). The roads, mountains, cars and traffic were made for this game and are not real places or brands.
