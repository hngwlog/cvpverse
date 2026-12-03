import { campusLandmarkName } from './game/campusLabels';
import campusMap from './game/maps/campus-cvp.json';

const { width, height, layers, tilewidth, tileheight, tilesets } = campusMap;
const paths = layers.find(layer => layer.name === 'Paths')?.data ?? [];
const foreground = layers.find(layer => layer.name === 'Foreground')?.data ?? [];
const structures = layers.find(layer => layer.name === 'Collision')?.objects?.filter(
  block => !block.name.startsWith('Hồ ·')
    && !block.name.startsWith('Hồ điều hòa')
    && !block.name.startsWith('Rãnh nước')
    && !block.name.startsWith('Hàng rào')
    && !block.name.startsWith('Bồn cây ngăn cốt sảnh')
    && !block.name.startsWith('Bờ kè chênh cốt')
    && !block.name.startsWith('Trụ cầu thư viện')
    && !block.name.startsWith('Cầu thang Nhà đa năng · thành'),
) ?? [];
const markers = layers.find(layer => layer.name === 'Interactions')?.objects ?? [];

const featureColors = {
  'pond-round': '#427d98',
  'pond-terrace': '#c2b784',
  'track-oval': '#a85947',
};

function belongsToTileset(gid: number, name: string) {
  const tileset = tilesets.find(set => set.name === name);
  return tileset !== undefined && gid >= tileset.firstgid && gid < tileset.firstgid + tileset.tilecount;
}

function isRoadTile(gid: number) {
  const roadSet = tilesets.find(set => set.name === 'road-campus');
  return roadSet !== undefined && gid >= roadSet.firstgid && gid < roadSet.firstgid + roadSet.tilecount && gid - roadSet.firstgid !== 6;
}

function isCanalWaterTile(gid: number) {
  const canalSet = tilesets.find(set => set.name === 'cvp-canal');
  return canalSet !== undefined && gid >= canalSet.firstgid && gid < canalSet.firstgid + canalSet.tilecount && gid - canalSet.firstgid !== 2;
}

function isCanalBridgeTile(gid: number) {
  const canalSet = tilesets.find(set => set.name === 'cvp-canal');
  return canalSet !== undefined && gid === canalSet.firstgid + 2;
}

function featureBounds(name: string) {
  const cells = paths.flatMap((gid, index) => (
    belongsToTileset(gid, name) ? [{ x: index % width, y: Math.floor(index / width) }] : []
  ));
  if (cells.length === 0) return;
  const xs = cells.map(cell => cell.x);
  const ys = cells.map(cell => cell.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x + 1, height: Math.max(...ys) - y + 1 };
}

const road = paths.map((gid, index) =>
  isRoadTile(gid) ? `M${index % width} ${Math.floor(index / width)}h1v1h-1z` : '').join('');
const retentionWater = paths.map((gid, index) =>
  (belongsToTileset(gid, 'cvp-retention-pond') || belongsToTileset(gid, 'water-fill') || isCanalWaterTile(gid))
    ? `M${index % width} ${Math.floor(index / width)}h1v1h-1z`
    : '').join('');
const elevatedBridge = foreground.map((gid, index) =>
  belongsToTileset(gid, 'cvp-library-bridge') ? `M${index % width} ${Math.floor(index / width)}h1v1h-1z` : '').join('');
const outdoorCourts = paths.map((gid, index) =>
  belongsToTileset(gid, 'cvp-outdoor-courts') ? `M${index % width} ${Math.floor(index / width)}h1v1h-1z` : '').join('');
const path = paths.map((gid, index) =>
  (['path-paving', 'path-steps', 'cvp-sports-stairs', 'cvp-pond-stairs', 'cvp-podium-edge'].some(name => belongsToTileset(gid, name)) || isCanalBridgeTile(gid))
    ? `M${index % width} ${Math.floor(index / width)}h1v1h-1z`
    : '').join('');
const pond = featureBounds('cvp-pond-round') ?? featureBounds('pond-round');
const terrace = featureBounds('cvp-curved-terraces') ?? featureBounds('pond-terrace');
const track = featureBounds('cvp-stadium-oval') ?? featureBounds('track-oval');

export function CampusOverview() {
  return <figure className="campus-overview">
    <svg role="img" aria-label="Sơ đồ lối đi và các điểm tham quan trong game" viewBox={`0 0 ${width} ${height}`}>
      <rect width={width} height={height} fill="#8aae89" />
      {road && <path d={road} fill="#6d7c84" />}
      <path d={path} fill="#e9dec3" />
      {outdoorCourts && <path d={outdoorCourts} fill="#5b8f8c" />}
      {retentionWater && <path data-map-feature="water-fill" d={retentionWater} fill={featureColors['pond-round']} />}
      {structures.map(block => <rect key={block.id} x={block.x / tilewidth} y={block.y / tileheight} width={block.width / tilewidth} height={block.height / tileheight} fill="#487177" />)}
      {terrace && <path data-map-feature="pond-terrace"
        d={`M${terrace.x + terrace.width * .12} ${terrace.y + terrace.height * .08}Q${terrace.x + terrace.width * .95} ${terrace.y + terrace.height * .22} ${terrace.x + terrace.width * .88} ${terrace.y + terrace.height * .95}H${terrace.x + terrace.width * .28}Q${terrace.x + terrace.width * .42} ${terrace.y + terrace.height * .48} ${terrace.x + terrace.width * .05} ${terrace.y + terrace.height * .32}Z`}
        fill={featureColors['pond-terrace']} />}
      {pond && <ellipse data-map-feature="pond-round" cx={pond.x + pond.width / 2} cy={pond.y + pond.height / 2}
        rx={pond.width * .44} ry={pond.height * .4} fill={featureColors['pond-round']} />}
      {elevatedBridge && <path d={elevatedBridge} fill="#eef5f8" fillOpacity=".9" />}
      {track && <g data-map-feature="track-oval">
        <rect {...track} rx={track.height * .48} fill={featureColors['track-oval']} />
        <rect x={track.x + .55} y={track.y + .55} width={track.width - 1.1} height={track.height - 1.1}
          rx={track.height * .38} fill="#739a6b" stroke="#f3dfbe" strokeWidth=".16" />
      </g>}
      {markers.map((marker, index) => <g key={marker.id}>
        <circle cx={marker.x / tilewidth} cy={marker.y / tileheight} r="1.65" fill="#173d36" stroke="#fffdf7" strokeWidth=".2" />
        <text x={marker.x / tilewidth} y={marker.y / tileheight + .62} fill="#fffdf7" textAnchor="middle" fontSize="1.85">{index + 1}</text>
      </g>)}
    </svg>
    <figcaption>Sơ đồ trong game · Vị trí và đường đi mô phỏng</figcaption>
    <div className="campus-overview-key" aria-label="Chú giải sơ đồ">
      <span><i aria-hidden="true" style={{ backgroundColor: featureColors['pond-round'] }} />Mặt nước</span>
      <span><i aria-hidden="true" style={{ backgroundColor: featureColors['pond-terrace'] }} />Bậc cảnh quan</span>
      <span><i aria-hidden="true" style={{ backgroundColor: featureColors['track-oval'] }} />Đường chạy</span>
    </div>
    <ol>{markers.map(marker => <li key={marker.id}>{campusLandmarkName(marker.name)}</li>)}</ol>
  </figure>;
}
