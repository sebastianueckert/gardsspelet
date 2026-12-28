# Artwork

Every picture in the game is drawn by the Python in this folder (Python 3, numpy, Pillow).

    python3 tools/art/ground.py     # and things.py, people.py, animals.py, icons.py

Each script writes `public/art/<name>.png` and `.json`. The format is described in `atlas.py`.
One farm square is 24 x 24 art pixels. `sprites.py` and `kit.py` hold the shapes, colours and
building parts of the approved Småland midsummer look.

`scene.py` puts sprites from all sheets on the meadow, to check a change by eye.
