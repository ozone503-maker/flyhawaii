# Drop-in 3D models

Drop a .glb at one of these paths and the game uses it on the next load. Any scale and origin works: the game sizes it and sets it on the ground. Until a file is there, the game shows its stand-in.

- `models/crew/<id>.glb`: a character standing in their yard (stand-in: their 2D art)
- `models/cars/jessie.glb`: Jessie's jungle truck, nose toward +Z, about 5.3 m long (stand-in: the photo-painted pickup)
- `models/props/mantis-ship.glb`: Mantis's spaceship, parked in his yard and the forest behind (stand-in: green saucer)

Crew ids: jessie, ryan, ipo, erv, vidu, dirtyblakk, jeff, dia, maxwell, shockbot, tank, buffbro, pilot, monkey, fonk, gavin, rich, mantis, 4waze, jay, nonna, dave, skippy, dinny.

Goons and ghost jackers: `models/goons/goon1.glb` to `goon3.glb` and `models/ghosts/ghost1.glb` to `ghost3.glb`, in Muse's order. They show up once fights and ghost jackers are in.

The six base vehicles (bosses.js VEHICLES) will load from `models/vehicles/<base>.glb` once rival cars drive the roads: pickup, jeep, van, flatbed, atv, armored. Each character's color is in bosses.js CARS.
