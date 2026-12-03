import importlib.util
import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('campus_process', Path(__file__).parents[2] / 'scripts/campus_assets/process.py')
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)


class PipelineTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.raw = self.base / 'raw'
        self.raw.mkdir()
        pixels = [[(24, 60, 80, 255) if x > 3 and y > 3 else (10, 20, 30, 0) for x in range(32)] for y in range(48)]
        p.write_png(self.raw / 'sample.png', pixels)
        self.cfg = {'asset_id': 'academic_bay', 'columns': 1, 'firstgid': 3, 'creator': 'fixture', 'source': 'synthetic test', 'license': 'test', 'prompt': 'none', 'modifications': '2x', 'approval': 'pending', 'frames': [{'file': 'sample.png', 'crop': [0, 0, 32, 48], 'size': [64, 96], 'object': True}]}

    def test_sheet_preview_and_png_roundtrip(self):
        report = p.process(self.cfg, self.raw, self.base / 'out')
        sheet = p.read_png(self.base / 'out/academic-bay.png')
        preview = p.read_png(self.base / 'out/contact-sheet.png')
        self.assertEqual((len(sheet[0]), len(sheet)), (64, 96))
        self.assertEqual((len(preview[0]), len(preview)), (128, 192))
        self.assertEqual(sheet[0][0], (0, 0, 0, 0))
        self.assertEqual(sheet[8][8], (24, 60, 80, 255))
        self.assertEqual(report['tileset']['image'], '../tilesets/academic-bay.png')
        self.assertEqual(json.loads((self.base/'out/tileset.json').read_text())['firstgid'], 3)
        subprocess.run(['node', 'tests/campus_assets/validate-tileset.mjs', str(self.base/'out/tileset.json')], check=True, capture_output=True, text=True)
        self.assertEqual(report['frames'][0]['sha256'], __import__('hashlib').sha256((self.raw/'sample.png').read_bytes()).hexdigest())

    def test_reject_invalid_inputs(self):
        cases = [({'asset_id': 'unknown'}, 'Unknown'), ({'approval': 'approved'}, 'pending'), ({'firstgid': 0}, 'firstgid'), ({'columns': 2}, 'columns')]
        for change, msg in cases:
            with self.subTest(change=change):
                with self.assertRaisesRegex(ValueError, msg): p.process(self.cfg | change, self.raw, self.base/'out')
        for frame, msg in [({'crop': [0, 0, 99, 48]}, 'Crop'), ({'size': [64, 48]}, 'distort'), ({'offset': [0, 1]}, 'fit'), ({'file': '../evil.png'}, 'inside')]:
            with self.subTest(frame=frame):
                with self.assertRaisesRegex(ValueError, msg): p.process(self.cfg | {'frames': [self.cfg['frames'][0] | frame]}, self.raw, self.base/'out')

    def test_alpha_and_opaque_policy(self):
        bad = self.cfg | {'asset_id': 'terrain_grass', 'frames': [{'file': 'sample.png', 'crop': [0, 0, 32, 32]}]}
        with self.assertRaisesRegex(ValueError, 'Opaque'): p.process(bad, self.raw, self.base/'out')
        opaque = [[(1, 2, 3, 255)]*64 for _ in range(96)]
        p.write_png(self.raw/'opaque.png', opaque)
        bad = self.cfg | {'frames': [{'file': 'opaque.png', 'crop': [0, 0, 64, 96]}]}
        with self.assertRaisesRegex(ValueError, 'no transparent'): p.process(bad, self.raw, self.base/'out')

    def test_bottom_alignment_and_overwrite(self):
        cfg = self.cfg | {'frames': [{'file': 'sample.png', 'crop': [0, 0, 32, 48], 'offset': [0, 0], 'object': True}]}
        with self.assertRaisesRegex(ValueError, 'baseline'): p.process(cfg, self.raw, self.base/'out')
        p.process(self.cfg, self.raw, self.base/'out')
        with self.assertRaises(FileExistsError): p.process(self.cfg, self.raw, self.base/'out')

    def test_alpha_cleanup_and_multiple_frames(self):
        pixels = [[(5, 6, 7, 255) for _ in range(32)] for _ in range(32)]
        pixels[0][0] = (5, 6, 7, 5)
        p.write_png(self.raw/'edge.png', pixels)
        frame = {'file': 'edge.png', 'crop': [0, 0, 32, 32]}
        cfg = self.cfg | {'asset_id': 'pond_edge', 'columns': 2, 'alpha_cleanup': 5, 'frames': [frame, frame]}
        p.process(cfg, self.raw, self.base/'out')
        image = p.read_png(self.base/'out/pond-edge.png')
        self.assertEqual((len(image[0]), len(image)), (64, 32))
        self.assertEqual(image[0][0], (0, 0, 0, 0))
        self.assertEqual(image[0][32], (0, 0, 0, 0))
        self.assertEqual(image[1][0], (5, 6, 7, 255))

    def test_baseline_and_sheet_limits(self):
        floating = [[(1, 2, 3, 255) if y < 95 else (0, 0, 0, 0) for _ in range(64)] for y in range(96)]
        p.write_png(self.raw/'floating.png', floating)
        cfg = self.cfg | {'frames': [{'file': 'floating.png', 'crop': [0, 0, 64, 96]}]}
        with self.assertRaisesRegex(ValueError, 'visible pixel'): p.process(cfg, self.raw, self.base/'out')
        cfg = self.cfg | {'columns': 9, 'frames': self.cfg['frames'] * 9}
        with self.assertRaisesRegex(ValueError, '512'): p.process(cfg, self.raw, self.base/'out')

    def test_runtime_protection_from_other_working_directory(self):
        original = Path.cwd()
        try:
            os.chdir(self.base)
            runtime = Path(p.__file__).resolve().parents[2] / 'apps/web/src/game'
            with self.assertRaisesRegex(ValueError, 'separate'):
                p.process(self.cfg, self.raw, runtime / 'candidate-must-not-exist')
        finally:
            os.chdir(original)

    def test_corrupt_png(self):
        data = (self.raw/'sample.png').read_bytes()
        (self.raw/'sample.png').write_bytes(data[:-5] + b'xxxxx')
        with self.assertRaisesRegex(ValueError, 'CRC|IEND'): p.process(self.cfg, self.raw, self.base/'out')


if __name__ == '__main__': unittest.main()
