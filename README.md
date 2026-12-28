# Nyima La

> **Music build.** This branch is a fork of the live game that adds your own music: YouTube in its own player, and a mode that makes room for Spotify or any other app. The live game is on `main` and does not have it yet.

A 3D driving game that runs in the browser, on a computer or a phone.

**Play it: https://nyima-la.pages.dev/**

- Two roads: a 15.8 km loop over a high desert pass, and an 11 km loop through a cedar valley
- Three cars that handle differently, with damage, punctures and gears
- Indian road traffic that signals, gives way and answers your horn
- A map that turns with the car and shows the traffic
- Today's run: one short run a day, the same for everyone, with medals, a streak and a result to paste into a chat
- Race a friend's ghost: finish a run, send the link, and they drive against your car whenever they open it
- Crash videos: filmed again from the roadside in slow motion, upright, with sound, ready to send
- Free drive, races against five rivals, and a time trial with a ghost
- Play with friends: up to six in a room, with a code or a link, driving together or racing each other
- Times of day, monsoon rain, snowfall and a clear morning after it, sunbeams in the cedars, and a photo mode
- Snow that takes tyre tracks, piles up along the road and settles on the cars
- Keyboard, gamepad and touch, and steering by turning the phone

The menu opens at once. The first visit to a road downloads about 9 MB before you can drive and another 9 MB while you play. After that the files stay in your browser.

The old address, https://hey-rum-ba.github.io/nyima-la/, passes everyone on, together with their name, streak and times. If a network blocks the new one, the game stays and plays at the old one.

## Controls

| Key | Action |
| --- | --- |
| W, S | Accelerate, brake and reverse |
| A, D | Steer |
| Space | Handbrake |
| C | Camera |
| H | Horn, for as long as you hold it. Slower traffic moves over |
| O | Map: close by, or the whole road |
| F11 | Full screen, or press the button at the top |
| , and . | Quieter, louder |
| R | A new car on the road, at once |
| T | Next time of day or weather |
| L | Headlights |
| V | Self-drive |
| K | Make a video of the last crash, or of the last ten seconds |
| Backspace | Start a timed run again |
| P | Photo mode |
| U | Hide the dials |

## Playing with friends

Press Play with friends, open a room and send the link. The players' devices find each other through PeerJS's free public service and then talk directly to each other. Where a network does not allow that (mobile data, many college and office networks), the game switches by itself to a free public relay, [itty.ws](https://ittysockets.com), and locks the messages with a key made from the room code so that the relay cannot read them. Only share a code with people you know.

## Full screen on an iPhone

Apple does not let a web page fill an iPhone's screen. Tap Share in Safari, pick Add to Home Screen, and open the game from there: no address bar, and the picture runs to the edges. Your name, settings, streak and times go along the first time. The full screen button in the game shows the same steps. Everywhere else the button works directly.

## Today's run and ghosts

A new run opens at midnight in India. The road, the car and the weather are the same for everyone that day, and your best try counts. Repairs cost five seconds. The link you send holds your whole drive in about 300 letters, so nothing is stored on a server. Times are kept in your browser and can be altered by anyone who really wants to: this is for beating friends, not for prizes.

## Crash videos

After a crash, press K or the button. The game films the last seconds again from the roadside, adds the sound, and gives you an MP4 of about ten seconds. It is made on your own device and is not uploaded anywhere. Chrome, Edge and Safari make the best files.

## Visitor count

The site counts visits with Cloudflare Web Analytics, which sets no cookies and does not follow people around.

## Run it on your computer

It has no build step, but it needs a web server: run `python3 -m http.server` in this folder and open http://localhost:8000.

## Credits

Rock, scree, sand and grass textures are scans from [ambientCG](https://ambientcg.com) (CC0). Drawn with [three.js](https://threejs.org) (MIT, see `vendor/three-LICENSE.txt`). Friends are connected with [PeerJS](https://peerjs.com) (MIT, see `vendor/peer-LICENSE.txt`). Videos are packed with [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) (MIT, licence at the top of the file). The roads, mountains, cars and traffic were made for this game and are not real places or brands.
