#!/usr/bin/env python3
"""Process maintainer-supplied, non-interlaced 8-bit RGB/RGBA PNG artwork."""
import argparse
import hashlib
import json
import struct
import sys
import zlib
from pathlib import Path

SPECS = {
    'terrain_grass': (32, 32, 'opaque'), 'terrain_soil': (32, 32, 'opaque'),
    'path_paving': (32, 32, 'opaque'), 'path_steps': (32, 32, 'opaque'),
    'academic_bay': (64, 96, 'transparent'), 'academic_end': (64, 96, 'transparent'),
    'main_entry': (128, 96, 'transparent'), 'hall_bay': (64, 96, 'transparent'),
    'residential_dining': (64, 96, 'transparent'), 'library_pier': (64, 96, 'transparent'),
    'library_curve': (64, 64, 'transparent'), 'water_fill': (32, 32, 'opaque'),
    'pond_edge': (32, 32, 'transparent'), 'terrace_edge': (32, 32, 'transparent'),
    'court_tile': (32, 32, 'opaque'), 'sports_roof': (64, 96, 'transparent'),
    'shrub': (32, 32, 'transparent'), 'tree': (64, 96, 'transparent'),
    'bench_bin': (32, 32, 'transparent'), 'wayfinding': (32, 64, 'transparent'),
    'ground_shadow': (32, 32, 'transparent'), 'canopy_overlay': (32, 32, 'transparent'),
}
OBJECT_IDS = {'academic_bay', 'academic_end', 'main_entry', 'hall_bay', 'residential_dining',
              'library_pier', 'library_curve', 'sports_roof', 'shrub', 'tree', 'bench_bin', 'wayfinding'}
SIGNATURE = b'\x89PNG\r\n\x1a\n'


def read_png(path):
    if Path(path).stat().st_size > 16 * 1024 * 1024: raise ValueError('PNG exceeds 16 MiB')
    data = Path(path).read_bytes()
    if not data.startswith(SIGNATURE):
        raise ValueError('Not a PNG')
    pos, chunks, ihdr, ended = 8, [], None, False
    while pos < len(data):
        if pos + 12 > len(data): raise ValueError('Truncated PNG chunk')
        n = struct.unpack_from('>I', data, pos)[0]
        end = pos + 12 + n
        if end > len(data): raise ValueError('Truncated PNG chunk')
        kind, payload = data[pos+4:pos+8], data[pos+8:pos+8+n]
        if zlib.crc32(kind + payload) & 0xffffffff != struct.unpack_from('>I', data, pos+8+n)[0]:
            raise ValueError('PNG CRC mismatch')
        if kind == b'IHDR':
            if ihdr is not None or pos != 8 or n != 13: raise ValueError('Invalid IHDR')
            ihdr = struct.unpack('>IIBBBBB', payload)
        elif kind == b'IDAT': chunks.append(payload)
        elif kind == b'IEND':
            if n != 0 or end != len(data): raise ValueError('Invalid IEND')
            ended = True
            break
        elif kind == b'tRNS': raise ValueError('PNG tRNS not supported; export RGBA')
        elif kind[0] & 32 == 0: raise ValueError('Unsupported critical PNG chunk')
        pos = end
    if not ihdr or not ended or not chunks: raise ValueError('Incomplete PNG')
    w, h, depth, color, compression, filtering, interlace = ihdr
    if not (0 < w <= 1024 and 0 < h <= 1024 and depth == 8 and color in (2, 6) and compression == filtering == interlace == 0):
        raise ValueError('Use non-interlaced 8-bit RGB or RGBA PNG, max 1024×1024')
    bpp = 3 if color == 2 else 4
    stride = w * bpp
    try:
        inflater = zlib.decompressobj()
        raw = inflater.decompress(b''.join(chunks), (stride + 1) * h + 1)
        if not inflater.eof or inflater.unused_data: raise ValueError('Invalid compressed PNG length')
    except zlib.error as exc: raise ValueError('Invalid compressed PNG') from exc
    if len(raw) != (stride + 1) * h: raise ValueError('Invalid PNG data length')
    rows, prev = [], bytearray(stride)
    for y in range(h):
        f = raw[y*(stride+1)]
        if f > 4: raise ValueError('Invalid PNG filter')
        row = bytearray(raw[y*(stride+1)+1:(y+1)*(stride+1)])
        for x in range(stride):
            a = row[x-bpp] if x >= bpp else 0
            b = prev[x]
            c = prev[x-bpp] if x >= bpp else 0
            p = a + b - c
            pa, pb, pc = abs(p-a), abs(p-b), abs(p-c)
            predictor = (0, a, b, (a+b)//2, a if pa <= pb and pa <= pc else b if pb <= pc else c)[f]
            row[x] = (row[x] + predictor) & 255
        rows.append([tuple(row[x:x+bpp]) + ((255,) if bpp == 3 else ()) for x in range(0, stride, bpp)])
        prev = row
    return rows


def write_png(path, rows):
    h, w = len(rows), len(rows[0])
    def chunk(kind, payload):
        return struct.pack('>I', len(payload)) + kind + payload + struct.pack('>I', zlib.crc32(kind + payload) & 0xffffffff)
    raw = b''.join(b'\0' + b''.join(bytes(pixel) for pixel in row) for row in rows)
    data = SIGNATURE + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    Path(path).write_bytes(data)


def positive(value, name):
    if type(value) is not int or value <= 0: raise ValueError(f'{name} must be a positive integer')
    return value


def process(config, raw_dir, output):
    if not isinstance(config, dict): raise ValueError('Config must be an object')
    asset_id = config.get('asset_id')
    if asset_id not in SPECS: raise ValueError('Unknown asset_id')
    fw, fh, alpha = SPECS[asset_id]
    frames = config.get('frames')
    if not isinstance(frames, list) or not frames: raise ValueError('frames must be a nonempty array')
    columns = positive(config.get('columns'), 'columns')
    if columns > len(frames) or len(frames) % columns: raise ValueError('columns must divide frame count; no empty slots')
    if fw*columns > 512 or fh*(len(frames)//columns) > 512: raise ValueError('Sheet exceeds 512×512 candidate limit')
    firstgid = positive(config.get('firstgid'), 'firstgid')
    if firstgid + len(frames) - 1 > 0x0fffffff: raise ValueError('GID range exceeds Tiled unflagged range')
    for key in ('creator', 'source', 'license', 'prompt', 'modifications', 'approval'):
        if not isinstance(config.get(key), str) or not config[key].strip(): raise ValueError(f'Missing provenance: {key}')
    if config['approval'] != 'pending': raise ValueError('Output is always a pending candidate')
    threshold = config.get('alpha_cleanup', 0)
    if type(threshold) is not int or not 0 <= threshold <= 254: raise ValueError('alpha_cleanup must be 0..254')
    sheet = [[(0, 0, 0, 0)] * (fw * columns) for _ in range(fh * (len(frames)//columns))]
    records = []
    raw_root = Path(raw_dir).resolve()
    for index, frame in enumerate(frames):
        if not isinstance(frame, dict): raise ValueError('Invalid frame')
        source = frame.get('file')
        if not isinstance(source, str) or Path(source).is_absolute(): raise ValueError('Frame file must be a relative path')
        path = (raw_root / source).resolve()
        if not path.is_relative_to(raw_root) or path.suffix.lower() != '.png': raise ValueError('Frame must be a PNG inside raw directory')
        pixels = read_png(path)
        crop = frame.get('crop')
        if not isinstance(crop, list) or len(crop) != 4 or any(type(v) is not int for v in crop): raise ValueError('crop must be integer [x,y,width,height]')
        x, y, w, h = crop
        if x < 0 or y < 0 or w <= 0 or h <= 0 or x+w > len(pixels[0]) or y+h > len(pixels): raise ValueError('Crop outside PNG')
        size = frame.get('size', [w, h])
        if not isinstance(size, list) or len(size) != 2: raise ValueError('size must be [width,height]')
        sw, sh = (positive(v, 'size') for v in size)
        if sw*h != sh*w: raise ValueError('Non-uniform resize would distort artwork')
        if not ((sw % w == 0 and sh % h == 0) or (w % sw == 0 and h % sh == 0)):
            raise ValueError('Resize must use an integer pixel-grid scale')
        offset = frame.get('offset', [0, fh-sh])
        if not isinstance(offset, list) or len(offset) != 2 or any(type(v) is not int for v in offset): raise ValueError('offset must be integer [x,y]')
        ox, oy = offset
        if ox < 0 or oy < 0 or ox+sw > fw or oy+sh > fh: raise ValueError('Artwork does not fit frame')
        if asset_id in OBJECT_IDS and oy+sh != fh: raise ValueError('Object canvas must align to bottom baseline')
        canvas = [[(0, 0, 0, 0)] * fw for _ in range(fh)]
        for dy in range(sh):
            for dx in range(sw):
                px = pixels[y + dy*h//sh][x + dx*w//sw]
                canvas[oy+dy][ox+dx] = (0, 0, 0, 0) if px[3] <= threshold else px
        alphas = [px[3] for row in canvas for px in row]
        if max(alphas) == 0: raise ValueError('Frame is fully transparent')
        if asset_id in OBJECT_IDS and not any(px[3] for px in canvas[-1]): raise ValueError('Object has no visible pixel on foot baseline')
        if alpha == 'opaque' and min(alphas) != 255: raise ValueError('Opaque asset contains transparency')
        if alpha == 'transparent' and min(alphas) == 255: raise ValueError('Transparent asset has no transparent pixels')
        sx, sy = (index % columns)*fw, (index//columns)*fh
        for row in range(fh): sheet[sy+row][sx:sx+fw] = canvas[row]
        records.append({'file': source, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(), 'crop': crop, 'size': size, 'offset': offset, 'object': asset_id in OBJECT_IDS, 'alpha_min': min(alphas), 'alpha_max': max(alphas)})
    output = Path(output)
    runtime = Path(__file__).resolve().parents[2] / 'apps/web/src/game'
    if output.resolve().is_relative_to(runtime) or raw_root.is_relative_to(output.resolve()) or output.resolve().is_relative_to(raw_root): raise ValueError('Output must be separate from raw and runtime directories')
    output.mkdir(parents=True, exist_ok=False)
    name = asset_id.replace('_', '-')
    write_png(output / f'{name}.png', sheet)
    # Checkerboard makes transparency visible; 2× nearest-neighbour contact sheet.
    preview = []
    for y, row in enumerate(sheet):
        line = []
        for x, (r, g, b, a) in enumerate(row):
            bg = 224 if (x//8+y//8)%2 == 0 else 176
            rgb = tuple((v*a + bg*(255-a))//255 for v in (r,g,b)) + (255,)
            line.extend([rgb, rgb])
        preview.extend([line, line[:]])
    write_png(output / 'contact-sheet.png', preview)
    tileset = {'firstgid': firstgid, 'name': name, 'tilewidth': fw, 'tileheight': fh, 'tilecount': len(frames), 'columns': columns, 'image': f'../tilesets/{name}.png', 'imagewidth': fw*columns, 'imageheight': fh*(len(frames)//columns), 'margin': 0, 'spacing': 0}
    (output / 'tileset.json').write_text(json.dumps(tileset, indent=2) + '\n')
    report = {'asset_id': asset_id, 'frame_size': [fw, fh], 'anchor': 'bottom-left for tile objects; y is foot baseline', 'alpha_policy': alpha, 'alpha_cleanup': threshold, 'provenance': {k: config[k] for k in ('creator','source','license','prompt','modifications','approval')}, 'frames': records, 'tileset': tileset, 'collision': 'Authored independently in Collision layer; not inferred from alpha.'}
    (output / 'candidate.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n')
    # Re-read the file written, not just declared metadata.
    actual = read_png(output / f'{name}.png')
    if len(actual) != tileset['imageheight'] or len(actual[0]) != tileset['imagewidth'] or actual != sheet: raise ValueError('Output pixels or dimensions mismatch')
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('config'); parser.add_argument('raw_dir'); parser.add_argument('output')
    args = parser.parse_args()
    try:
        config = json.loads(Path(args.config).read_text())
        process(config, args.raw_dir, args.output)
        print('Candidate generated for review:', args.output)
    except (ValueError, OSError, KeyError, TypeError, json.JSONDecodeError) as exc:
        print(f'Error: {exc}', file=sys.stderr)
        return 1
    return 0

if __name__ == '__main__': sys.exit(main())
