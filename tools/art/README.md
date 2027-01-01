# Artwork

Every picture in the game is drawn by the Python in this folder (Python 3, numpy, Pillow).

    python3 tools/art/ground.py     # and things.py, people.py, neighbours.py, animals.py, horse.py, sheep.py, cows.py, fox.py, icons.py, decor.py, pets.py

Each script writes `public/art/<name>.png` and `.json`. The format is described in `atlas.py`.
One farm square is 24 x 24 art pixels. `sprites.py` and `kit.py` hold the shapes, colours and
building parts of the approved Småland midsummer look.

`horse.py` models the horse and the cart in three dimensions, to show them from 16 directions.
`horse_close` in it is the head for the page where she is stroked, cut off at the lower edge of the picture.
Its measures are repeated at the top of `src/view/outfit.ts`.

Improved houses are called `henhouse.2`, `henhouse.3` and so on, with `.build` for the picture while they are
being built. The footprints and what each step gives are in `HOUSES` in `src/data/balance.ts`.

The looks of the hens are in `PLUMAGE` (close up) and `SMALL` in `animals.py`, with the same names as `HEN_COLOURS`
and `HATCH_COLOURS`. Chicks have one of four kinds of down (`DOWN`); a young hen is the small hen at 3/4 of the size.

`neighbours.py` draws the people who buy at the stall, with the rig from `people.py`, and their bicycles. The game puts
`ware.<good>.<1-3>` and `honesty.<0-3>` on `stall.empty`, `stall.2.empty` and `stall.3.empty`, at the places in `WARES`.

`hold.right` (the girls and the neighbours) is standing with the basket, for when a wish is handed over.

`mill.body` stands still. The game puts `mill.sails.<0-11>` on it at `mill.hub`, and `mill.wheat.<1-3>` and `mill.flour.<1-3>`
at `mill.sacks`. The plain `mill` has all of it and is used in the menus.

`bakery.body` has a cold oven. The game puts `bakery.fire.<0-3>` in it at `bakery.oven`, and sacks of flour and `ware.<good>.<1-3>`
at `bakery.wares`. The smoke comes from `bakery.smoke`. The plain `bakery` has all of it and is used in the menus.

`trough`, `trough.1`-`trough.3` and `trough.full` show how many rounds of food are left (`FEED_ROUNDS` in `balance.ts`).

`feeder`, `feeder.1`-`feeder.3` and `feeder.full` are the same trough with the feeder behind it. `harvester.drive` is seen from the side and mirrored.

`crop.<kind>.<stage>.thirsty` and `.withered` are made from the healthy crop by `droop` in `ground.py`. Poorly animals use `.sleep`.

`decor.py` draws the later decorations. The game puts `swing.seat.<0-8>` (from the farthest back to the nearest) on `swing.frame`, and a
girl with `farmer.<a|b>.swing.<0-2>` at `swing.seat`. The plain `swing` has a seat and is used in the menus.

`pets.py` draws the dog, and the cat and the dog from near. The small cat is in `animals.py`. Both need `.sit`, `.sleep`, `.walk`, and `.close` with `.idle` and `.happy`.

`scene.py` puts sprites from all sheets on the meadow, to check a change by eye.

The game puts `churns` by the door of `cowshed`, or `milktank` when the farm has a milking machine.
