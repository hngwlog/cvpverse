export type MapObject = { id: number; name: string; x: number; y: number; width: number; height: number; gid?: number; point?: boolean; properties?: Array<{ name: string; value: string }> };
export type MapLayer = { name: string; type: string; data?: number[]; objects?: MapObject[] };
export type GameMap = { width: number; height: number; layers: MapLayer[]; tilesets: Array<{ firstgid: number; tilecount: number; columns: number; tilewidth: number; tileheight: number; image: string }> };
export function validateMap(map: unknown, availableImages: string[], destinations: Record<string, string[]>, expectedId?: string): GameMap;
