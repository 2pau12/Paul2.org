"""Makes data/large.txt: the largest towns and how high they lie, for "over which towns does the space station cross the Moon next?" (moon.html).

  python3 tools/large.py .../cities1000.txt      GeoNames' own table, CC BY 4.0. It also lies in the npm package cities-with-1000

One line for each town, the largest first:  name|country|latitude|longitude|height in metres
The towns come from data/cities.txt. The height counts: with the Moon 30 degrees up, somebody 1,000 metres higher stands 1.7 km beside the strip."""
import collections
import math
import os
import sys

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
MOST = 900


def main(path):
    grid = collections.defaultdict(list)
    for line in open(path, encoding='utf8'):
        q = line.rstrip('\n').split('\t')
        if len(q) > 16 and q[16] and int(q[14] or 0) >= 1000 and int(q[16]) > -500:
            lat, lon = float(q[4]), float(q[5])
            grid[int(lat // 1), int(lon // 1)].append((lat, lon, int(q[14]), int(q[16])))
    out, without, seen = [], [], set()
    for line in open(os.path.join(HERE, 'cities.txt'), encoding='utf8'):
        name, land, lat, lon = line.rstrip('\n').split('|')[:4]
        if land.islower() or (name, land) in seen:  # part of a larger town, or a second one of the same name
            continue
        a, b, best, next_to = float(lat), float(lon), None, None
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for y, x, people, high in grid[int(a // 1) + i, int(b // 1) + j]:
                    km = math.hypot(y - a, (x - b) * math.cos(math.radians(a))) * 111.2
                    if km < 12 and (best is None or km - math.log10(people) * 4 < best[0]):  # the town itself, not one of its small neighbours
                        best = (km - math.log10(people) * 4, high)
                    if km < 45 and (next_to is None or km < next_to[0]):  # some large towns in China stand in the table under another name and place: then the nearest one
                        next_to = (km, high)
        best = best or next_to
        if best is None:
            without.append(name)
            continue
        seen.add((name, land))
        out.append(f'{name}|{land}|{lat}|{lon}|{max(0, best[1]) if best else 0}')
        if len(out) == MOST:
            break
    open(os.path.join(HERE, 'large.txt'), 'w', encoding='utf8').write('\n'.join(out) + '\n')
    print(len(out), 'towns, no height for', ', '.join(without) or 'none')


main(sys.argv[1])
