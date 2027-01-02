# KUMAMOTION · 熊本

An open-world game in the browser, set in the real centre of Kumamoto, Japan: Tōrichō-suji, the Shimotōri, Kamitōri and Sunroad arcades, Kumamoto Castle, Sakuramachi and Shirakawa Park, and on past Fujisaki shrine and the Kokai market street to the Kurokami campus of Kumamoto University, the Shirakawa levee and the foot of Mt Tatsuta, and north to the big riverside park in Tsuboi and the shops of Shimizu, and east across the river to Gakuen-ōdori in Ōe. You can walk the whole way. No server; it can be installed, and then also opens without a connection.

**Play: https://rendicahya.github.io/kumamotion/** (any current browser with WebGL 2, on a computer, phone or tablet; about 42 MB to load once, 28 MB on the low setting, 23 MB on a phone, and it begins before all of it has arrived)

![Kumamoto Castle](docs/castle.jpg)
![Shimotōri arcade](docs/shimotori.jpg)

## What is in it

- **The actual city.** About 17,800 buildings from the national 3D city model, 1 m terrain with the castle's stone terraces, real streets, lanes, signals, crossings, tram line and stops. Kumamoto Castle, its keep and the Nagabei wall are modelled by hand on their surveyed positions, and so are the brick halls and Red Gate of the Fifth High School, Fujisaki Hachimangū and the stalls and canopies of Kokai.
- **City life.** Traffic that keeps left and obeys the lights, trams you can ride, the two-car trains of the Kumamoto Electric Railway with their stations and level crossings, pedestrians who shop, wait, chat and open umbrellas in the rain, day and night, weather, radio.
- **Stroll mode.** The first choice in the menu: see the city through your own eyes, with no missions or police. Pick a place, time of day, weather and season (cherry blossom at the castle, cicadas in summer, ginkgo gold, bare winter branches), visit the Mizuakari candle nights (every autumn evening from six to ten), take one of eighteen guided walks, sit on benches, ride the tram, the train, a bicycle or a motorcycle, take any parked car and drive it from behind the wheel, and read short notes about real places.
- **Story mode.** Walk, cycle, ride or drive 14 vehicles; six story missions; taxi work; a 16-stop stamp rally of landmarks; a police system without guns.
- **Offline.** Once the game has run, it opens without a connection, at the graphics setting it was played with. The menu has a button to install it (Chrome, Edge and other browsers that offer this). A running game asks every ten seconds whether a newer version is out and then shows a button; it never reloads by itself.
- Indonesian and English interface. Keyboard and mouse, a gamepad, or on-screen controls: on a phone the game opens in landscape and fills the screen at the first tap. (iPhones only allow that for apps on the home screen: Share, Add to Home Screen.)

Shops, brands, characters and story are fictional. Only public street and landmark names are real.

## Controls

| Key | Action |
| --- | --- |
| WASD + mouse | Move, look, drive |
| Shift / Alt / Space | Sprint, go fast in or on a vehicle / walk slowly / jump, handbrake |
| F | Enter or leave a vehicle |
| E | Talk, board a tram or train, buy a drink |
| Left / right click | Punch / kick |
| T, R, H, G | Taxi work, radio, horn (on a bicycle the bell), siren |
| M | City map: pick any spot to go there or get directions |
| C, V, Esc | Camera, look back, pause (at the wheel and on two wheels the view goes where the vehicle goes; view, zoom and map settings are kept) |
| N | Small map (stroll mode) |

On a touch screen: left thumb to walk or steer (push far forward to run, or to cycle fast), drag on the right to look, pinch to zoom, and buttons for everything else; the line that says what can be done here is a button too.

## Development

```
npm install
npm run dev        # http://localhost:5199
npm run typecheck
npm test           # also checks the shipped city data
npm run build
```

Every push to `main` runs the checks and deploys to GitHub Pages. `tools/` holds the data pipeline that turns the sources below into `public/data` and `public/tex`, and the half-size copies for the lightest setting in `public/lite` (`node tools/9-lite.mjs`). `node tools/22-roads.mjs` runs last over the map data and makes the streets whole: lanes, kerbs, painted lines, slopes and the small bridges over streams. After every build of the map `node tools/23-pack.mjs` stores it tightly for the download; `--open <dir>` turns it back into the form the other tools work on. It also cuts the ground into the squares in `public/tile`, so a phone fetches only those around the player before the game begins and the others afterwards. `node tools/24-hands.mjs` runs after `8-avatars.mjs` and adds which finger joint moves which part of a hand, so riders can close theirs round the handlebar. `node tools/25-hair.mjs` follows it and mends the hair: one side per lock, smooth normals, see-through gaps between the strands. `node tools/26-stand.mjs` runs after `6-vehpack.mjs` and makes the motorcycle's stand a part that folds. The pipeline is not needed to run or build the game.

## Data and licences

| Source | Used for | Licence |
| --- | --- | --- |
| [PLATEAU](https://www.mlit.go.jp/plateau/), Kumamoto City 2022, MLIT Japan | Buildings (processed) | CC BY 4.0 |
| [GSI Tiles](https://maps.gsi.go.jp/development/ichiran.html), 国土地理院 | Elevation, aerial imagery (processed) | GSI terms, attribution |
| [Kumamoto Prefectural Police](https://www.pref.kumamoto.jp/site/police/198637.html), list of audible signals | Which crossings sound, and when (facts only) | |
| [Fujisaki Hachimangu](https://fujisakigu.or.jp/about/keidai/) | Layout and history of the shrine (facts only) | |
| [Kumamoto Nichinichi Shimbun](https://kumanichi.com/articles/2049679), [Wikipedia](https://ja.wikipedia.org/wiki/桜山神社_(熊本市)) | History of Sakurayama Shrine (facts only) | |
| © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | Streets, trams, points of interest | ODbL 1.0 |
| [Poly Haven](https://polyhaven.com) | Surface materials | CC0 |
| [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) | People and animations | MIT |
| [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/) ([BVH conversion](https://github.com/una-dinosauria/cmu-mocap), trials 16_03 and 49_04) | Jumping motion. The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. | Free for all uses |
| Sketchfab: own.guest, DanielZhabotinsky, ProPolyModels, ahadika, Nyilonelycompany, Bandit.545, Alex.Ka., volkovatatyana | Vehicles (modified, badges removed) | CC BY 4.0 |
| Google Fonts, Barlow Condensed | Shop signs, interface | OFL |

The street-network data in `public/data/world.bin` is a derivative database of OpenStreetMap and is available under the ODbL.
