import { VI } from '../content/vi';
import type { DestinationId } from '../game/types';

export interface Box2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  /** Optional bottom elevation for elevated colliders (rooftop props, mountain structures) so ground players pass underneath */
  minY?: number;
  /** True for solid obstacles (walls/buildings/fences); false for walkable curbs/platforms */
  solid: boolean;
}

export interface BuildingSpec {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  wallColor: string;
  roofColor: string;
  trimColor: string;
  roofType: 'flat' | 'pitched' | 'terrace';
  facing: 'N' | 'S' | 'E' | 'W';
  hasAwning?: boolean;
  awningColor?: string;
  doorColor?: string;
  isShop?: boolean;
  hasWaterTank?: boolean;
}

export interface RoadRect {
  x: number;
  z: number;
  w: number;
  d: number;
  kind: 'road' | 'alley' | 'sidewalk' | 'plaza';
  y: number;
}

export interface DestinationSpec {
  id: DestinationId;
  name: string;
  address: string;
  x: number;
  z: number;
  markerColor: string;
}

export interface PropPoint {
  x: number;
  z: number;
  scale?: number;
  rotY?: number;
}

export const WORLD_HALF_SIZE = 56;

// Player starts in the open sunny courtyard beside the Diliveri Depot facing North-East down the main street
export const PLAYER_SPAWN = {
  x: -5.5,
  y: 0.16,
  z: 7.5,
  yaw: Math.PI * 0.85, // Looking toward the main crossroads and water tower landmark
};

export const DEPOT_POINT = {
  x: -10.5,
  z: 5.5,
  pickupRadius: 3.1,
};

export const DESTINATIONS: Record<DestinationId, DestinationSpec> = {
  blue_gate: {
    id: 'blue_gate',
    name: VI.destinations.blue_gate.name,
    address: VI.destinations.blue_gate.address,
    x: -10.5,
    z: -32.8,
    markerColor: '#4d94a8',
  },
  corner_pottery: {
    id: 'corner_pottery',
    name: VI.destinations.corner_pottery.name,
    address: VI.destinations.corner_pottery.address,
    x: 10.6,
    z: -12.5,
    markerColor: '#e07a5f',
  },
  alley_grocery: {
    id: 'alley_grocery',
    name: VI.destinations.alley_grocery.name,
    address: VI.destinations.alley_grocery.address,
    x: 32.5,
    z: 11.5,
    markerColor: '#d98a4e',
  },
  courtyard_cafe: {
    id: 'courtyard_cafe',
    name: VI.destinations.courtyard_cafe.name,
    address: VI.destinations.courtyard_cafe.address,
    x: -26.8,
    z: 27.5,
    markerColor: '#c86d53',
  },
  tile_roof_house: {
    id: 'tile_roof_house',
    name: VI.destinations.tile_roof_house.name,
    address: VI.destinations.tile_roof_house.address,
    x: 11.5,
    z: 33.0,
    markerColor: '#d4745a',
  },
  repair_shop: {
    id: 'repair_shop',
    name: VI.destinations.repair_shop.name,
    address: VI.destinations.repair_shop.address,
    x: 31.4,
    z: -28.5,
    markerColor: '#5c8c89',
  },
  riverside_market: {
    id: 'riverside_market',
    name: VI.destinations.riverside_market.name,
    address: VI.destinations.riverside_market.address,
    x: 114.0,
    z: -13.5,
    markerColor: '#d96b4e',
  },
  market_bakery: {
    id: 'market_bakery',
    name: VI.destinations.market_bakery.name,
    address: VI.destinations.market_bakery.address,
    x: 114.0,
    z: -36.5,
    markerColor: '#dfa154',
  },
  river_pier: {
    id: 'river_pier',
    name: VI.destinations.river_pier.name,
    address: VI.destinations.river_pier.address,
    x: 180.5,
    z: -26.0,
    markerColor: '#4d94a8',
  },
  ice_factory: {
    id: 'ice_factory',
    name: VI.destinations.ice_factory.name,
    address: VI.destinations.ice_factory.address,
    x: 174.0,
    z: 28.0,
    markerColor: '#5c8c89',
  },
  pass_foot: {
    id: 'pass_foot',
    name: VI.destinations.pass_foot.name,
    address: VI.destinations.pass_foot.address,
    x: 175.5,
    z: 36.5,
    markerColor: '#c95c3c',
  },
  pass_overlook: {
    id: 'pass_overlook',
    name: VI.destinations.pass_overlook.name,
    address: VI.destinations.pass_overlook.address,
    x: 174.5,
    z: 126.5,
    markerColor: '#df6b4e',
  },
  unmarked_warehouse: {
    id: 'unmarked_warehouse',
    name: VI.destinations.unmarked_warehouse.name,
    address: VI.destinations.unmarked_warehouse.address,
    x: 241.0,
    z: 4.0,
    markerColor: '#d98c4a',
  },
  container_yard_9: {
    id: 'container_yard_9',
    name: VI.destinations.container_yard_9.name,
    address: VI.destinations.container_yard_9.address,
    x: 263.5,
    z: -12.0,
    markerColor: '#5c8c89',
  },
  tunnel_door: {
    id: 'tunnel_door',
    name: VI.destinations.tunnel_door.name,
    address: VI.destinations.tunnel_door.address,
    x: 288.2,
    z: 123.0,
    markerColor: '#ffd485',
  },
  overpass_kiosk: {
    id: 'overpass_kiosk',
    name: VI.destinations.overpass_kiosk.name,
    address: VI.destinations.overpass_kiosk.address,
    x: 114,
    z: -64,
    markerColor: '#df6b4e',
  },
  rooftop_greenhouse: {
    id: 'rooftop_greenhouse',
    name: VI.destinations.rooftop_greenhouse.name,
    address: VI.destinations.rooftop_greenhouse.address,
    x: 154,
    z: -100,
    markerColor: '#5c8486',
  },
  wind_tower_deck: {
    id: 'wind_tower_deck',
    name: VI.destinations.wind_tower_deck.name,
    address: VI.destinations.wind_tower_deck.address,
    x: 45,
    z: -96,
    markerColor: '#e6a04e',
  },
  ridge_relay: {
    id: 'ridge_relay',
    name: VI.destinations.ridge_relay.name,
    address: VI.destinations.ridge_relay.address,
    x: -23,
    z: -75,
    markerColor: '#e0914f',
  },
  crater_bunker: {
    id: 'crater_bunker',
    name: VI.destinations.crater_bunker.name,
    address: VI.destinations.crater_bunker.address,
    x: -35,
    z: -103,
    markerColor: '#5c8486',
  },
  wind_station_summit: {
    id: 'wind_station_summit',
    name: VI.destinations.wind_station_summit.name,
    address: VI.destinations.wind_station_summit.address,
    x: -9,
    z: -119,
    markerColor: '#df6b4e',
  },
  sky_pad: {
    id: 'sky_pad',
    name: VI.destinations.sky_pad.name,
    address: VI.destinations.sky_pad.address,
    x: 0,
    z: -124,
    markerColor: '#df6b4e',
  },
};

export const DESTINATION_LIST: DestinationSpec[] = Object.values(DESTINATIONS).filter(
  (d) => d.id !== 'sky_pad',
);

// Road network: Main N-S street (x=0, w=11), Main E-W street (z=0, w=11),
// plus side streets & narrow Vietnamese-style alleys (hẻm) creating shortcuts!
export const ROAD_RECTS: RoadRect[] = [
  // Main avenues (asphalt at y = 0.025; East road stops cleanly at the West bank of the East Canal at x = 48.4)
  { x: 0, z: 0, w: 11, d: 108, kind: 'road', y: 0.025 },
  { x: -2.8, z: 0, w: 102.4, d: 11, kind: 'road', y: 0.025 },

  // Secondary perimeter loop lanes
  { x: -34, z: 0, w: 7, d: 88, kind: 'road', y: 0.025 },
  { x: 34, z: -12, w: 7, d: 64, kind: 'road', y: 0.025 },
  { x: 0, z: -36, w: 76, d: 7, kind: 'road', y: 0.025 },
  { x: 0, z: 36, w: 76, d: 7, kind: 'road', y: 0.025 },

  // Narrow shortcut alleys (hẻm) at y = 0.08
  { x: -17, z: -20, w: 4.8, d: 30, kind: 'alley', y: 0.08 }, // North-west alley to blue gate
  { x: 18, z: 18, w: 4.8, d: 30, kind: 'alley', y: 0.08 }, // South-east alley
  { x: 20, z: -22, w: 28, d: 4.8, kind: 'alley', y: 0.08 }, // North-east cross alley
  { x: -18, z: 20, w: 28, d: 4.8, kind: 'alley', y: 0.08 }, // South-west cross alley

  // Sidewalks & courtyards at y = 0.16 (curb step = 0.135m from road)
  { x: -10.5, z: 9.5, w: 10, d: 8, kind: 'plaza', y: 0.16 }, // Diliveri Depot courtyard
  { x: -24.5, z: -10.5, w: 11, d: 10, kind: 'sidewalk', y: 0.16 },
  { x: 14.5, z: -10.5, w: 16, d: 10, kind: 'sidewalk', y: 0.16 },
  { x: 14.5, z: 11.5, w: 16, d: 12, kind: 'sidewalk', y: 0.16 },
  { x: -24.5, z: 11.5, w: 11, d: 12, kind: 'sidewalk', y: 0.16 },
  { x: -24.5, z: 27.5, w: 12, d: 10, kind: 'plaza', y: 0.16 }, // Cafe courtyard
  { x: 11.5, z: 28.5, w: 12, d: 9, kind: 'sidewalk', y: 0.16 },
  { x: 28.5, z: 26.5, w: 14, d: 12, kind: 'sidewalk', y: 0.16 },
  { x: -22, z: -28.5, w: 16, d: 9, kind: 'sidewalk', y: 0.16 },
  { x: 18, z: -29.5, w: 22, d: 8, kind: 'sidewalk', y: 0.16 },
];

// Townhouses, corner shops, and perimeter buildings (warm ivory, cream, terracotta, muted sage & ochre)
export const BUILDINGS: BuildingSpec[] = [
  // --- Diliveri Depot Stall (back-west of depot pad) ---
  {
    id: 'depot_booth',
    x: -14.2,
    z: 6.2,
    w: 4.8,
    d: 5.4,
    h: 3.4,
    wallColor: '#f3eadb',
    roofColor: '#d96b4e',
    trimColor: '#d96b4e',
    roofType: 'flat',
    facing: 'E',
    hasAwning: true,
    awningColor: '#d96b4e',
    doorColor: '#3a3c42',
    isShop: true,
  },

  // --- NW Quadrant (around Blue Gate & alleys) ---
  {
    id: 'nw_house_1',
    x: -10.5,
    z: -12.5,
    w: 7.5,
    d: 8.5,
    h: 7.4,
    wallColor: '#f0e4d2',
    roofColor: '#b9694c',
    trimColor: '#c98867',
    roofType: 'terrace',
    facing: 'E',
    hasWaterTank: true,
  },
  {
    id: 'nw_house_2',
    x: -24.5,
    z: -12.5,
    w: 8.2,
    d: 8.4,
    h: 6.2,
    wallColor: '#e7dfd0',
    roofColor: '#9b6750',
    trimColor: '#d5c1a4',
    roofType: 'pitched',
    facing: 'S',
  },
  {
    id: 'nw_house_3',
    x: -25.0,
    z: -26.5,
    w: 8.8,
    d: 8.6,
    h: 8.0,
    wallColor: '#ede0cc',
    roofColor: '#c46c4f',
    trimColor: '#a89681',
    roofType: 'terrace',
    facing: 'E',
    hasWaterTank: true,
  },
  {
    id: 'nw_blue_gate_house',
    x: -10.5,
    z: -27.5,
    w: 7.2,
    d: 7.6,
    h: 6.8,
    wallColor: '#efe7d8',
    roofColor: '#768c8c',
    trimColor: '#4d94a8',
    roofType: 'flat',
    facing: 'N',
    doorColor: '#3e8499', // Cửa sắt màu xanh!
  },

  // --- NE Quadrant (Pottery Shop & Repair Shop) ---
  {
    id: 'ne_pottery_shop',
    x: 16.5,
    z: -12.5,
    w: 8.6,
    d: 8.0,
    h: 6.4,
    wallColor: '#f3ebdc',
    roofColor: '#c96f52',
    trimColor: '#d98a64',
    roofType: 'terrace',
    facing: 'W',
    hasAwning: true,
    awningColor: '#d97a58',
    doorColor: '#5c4a3e',
    isShop: true,
  },
  {
    id: 'ne_house_mid',
    x: 25.5,
    z: -12.5,
    w: 7.4,
    d: 8.2,
    h: 8.8,
    wallColor: '#e5d9c4',
    roofColor: '#a66248',
    trimColor: '#c2a98e',
    roofType: 'flat',
    facing: 'S',
    hasWaterTank: true,
  },
  {
    id: 'ne_house_north',
    x: 13.5,
    z: -28.5,
    w: 9.2,
    d: 7.4,
    h: 7.2,
    wallColor: '#eee3cf',
    roofColor: '#be6a4c',
    trimColor: '#8d9b8f',
    roofType: 'pitched',
    facing: 'S',
  },
  {
    id: 'ne_repair_shop',
    x: 25.5,
    z: -28.5,
    w: 8.4,
    d: 7.6,
    h: 5.8,
    wallColor: '#e6dfd1',
    roofColor: '#6d7d7d',
    trimColor: '#5c8c89',
    roofType: 'flat',
    facing: 'E',
    hasAwning: true,
    awningColor: '#5c8c89',
    doorColor: '#3d4547',
    isShop: true,
  },

  // --- SW Quadrant (Cafe & Depot Side) ---
  {
    id: 'sw_house_1',
    x: -24.5,
    z: 11.0,
    w: 8.4,
    d: 8.2,
    h: 7.0,
    wallColor: '#f2e6d4',
    roofColor: '#ba694c',
    trimColor: '#cfa580',
    roofType: 'pitched',
    facing: 'N',
  },
  {
    id: 'sw_cafe',
    x: -20.5,
    z: 27.5,
    w: 9.2,
    d: 8.2,
    h: 5.4,
    wallColor: '#f4ecde',
    roofColor: '#c96f52',
    trimColor: '#c86d53',
    roofType: 'terrace',
    facing: 'W',
    hasAwning: true,
    awningColor: '#c86d53',
    doorColor: '#5a4337',
    isShop: true,
  },
  {
    id: 'sw_house_south',
    x: -10.5,
    z: 27.5,
    w: 7.2,
    d: 8.2,
    h: 7.6,
    wallColor: '#e9decb',
    roofColor: '#9c634c',
    trimColor: '#b9a38c',
    roofType: 'flat',
    facing: 'E',
    hasWaterTank: true,
  },

  // --- SE Quadrant (Grocery & Tile Roof House) ---
  {
    id: 'se_house_1',
    x: 11.0,
    z: 12.0,
    w: 7.6,
    d: 8.8,
    h: 7.8,
    wallColor: '#efe5d3',
    roofColor: '#be6a4e',
    trimColor: '#d09b72',
    roofType: 'terrace',
    facing: 'W',
  },
  {
    id: 'se_grocery',
    x: 26.5,
    z: 11.5,
    w: 8.8,
    d: 8.4,
    h: 6.0,
    wallColor: '#f2e9d8',
    roofColor: '#b86e4b',
    trimColor: '#d98a4e',
    roofType: 'flat',
    facing: 'E',
    hasAwning: true,
    awningColor: '#d98a4e',
    doorColor: '#4c4640',
    isShop: true,
  },
  {
    id: 'se_tile_house',
    x: 11.5,
    z: 27.5,
    w: 7.8,
    d: 7.8,
    h: 6.2,
    wallColor: '#f1e7d6',
    roofColor: '#c86245', // Mái ngói nổi bật
    trimColor: '#d4745a',
    roofType: 'pitched',
    facing: 'S',
    doorColor: '#6b4837',
  },
  {
    id: 'se_house_east',
    x: 26.5,
    z: 27.5,
    w: 8.6,
    d: 8.2,
    h: 7.4,
    wallColor: '#e7ddcb',
    roofColor: '#8d6c5a',
    trimColor: '#a89a87',
    roofType: 'terrace',
    facing: 'W',
    hasWaterTank: true,
  },

  // --- Outer Perimeter Framing Rowhouses (closes sightlines naturally, no empty void) ---
  // North edge
  { id: 'perim_n1', x: -34, z: -47, w: 15, d: 10, h: 7.5, wallColor: '#e8decb', roofColor: '#b56c52', trimColor: '#c7b59d', roofType: 'flat', facing: 'S' },
  { id: 'perim_n2', x: -14, z: -47, w: 16, d: 10, h: 8.6, wallColor: '#efe5d4', roofColor: '#9c6854', trimColor: '#b5a28c', roofType: 'terrace', facing: 'S', hasWaterTank: true },
  { id: 'perim_n3', x: 16, z: -47, w: 16, d: 10, h: 7.8, wallColor: '#e6dcc8', roofColor: '#c16f52', trimColor: '#c4aa8f', roofType: 'pitched', facing: 'S' },
  { id: 'perim_n4', x: 36, z: -47, w: 15, d: 10, h: 6.8, wallColor: '#ece3d2', roofColor: '#8a7666', trimColor: '#b4a591', roofType: 'flat', facing: 'S' },

  // South edge
  { id: 'perim_s1', x: -34, z: 47, w: 15, d: 10, h: 6.8, wallColor: '#ebe0ce', roofColor: '#b06950', trimColor: '#c2ad93', roofType: 'pitched', facing: 'N' },
  { id: 'perim_s2', x: -14, z: 47, w: 16, d: 10, h: 8.0, wallColor: '#e5dac7', roofColor: '#8f6956', trimColor: '#b6a48e', roofType: 'flat', facing: 'N' },
  { id: 'perim_s3', x: 16, z: 47, w: 16, d: 10, h: 7.2, wallColor: '#f0e6d5', roofColor: '#bc6d50', trimColor: '#c8b094', roofType: 'terrace', facing: 'N' },
  { id: 'perim_s4', x: 36, z: 47, w: 15, d: 10, h: 7.6, wallColor: '#e7ddcb', roofColor: '#9c6c56', trimColor: '#b29e88', roofType: 'flat', facing: 'N' },

  // West edge
  { id: 'perim_w1', x: -46, z: -26, w: 10, d: 18, h: 7.4, wallColor: '#ede2cf', roofColor: '#b56a4f', trimColor: '#c4af96', roofType: 'flat', facing: 'E' },
  { id: 'perim_w2', x: -46, z: 24, w: 10, d: 18, h: 6.8, wallColor: '#e6dcc9', roofColor: '#966b56', trimColor: '#b8a58f', roofType: 'pitched', facing: 'E' },

  // East edge
  { id: 'perim_e1', x: 46, z: -26, w: 10, d: 18, h: 7.8, wallColor: '#eee4d3', roofColor: '#bd6d50', trimColor: '#c9b49b', roofType: 'terrace', facing: 'W', hasWaterTank: true },
  { id: 'perim_e2', x: 46, z: 24, w: 10, d: 18, h: 7.0, wallColor: '#e6dbc8', roofColor: '#8e6d5a', trimColor: '#b5a38e', roofType: 'flat', facing: 'W' },
];

// Perimeter garden walls & iron dead-end gates closing street ends cleanly
export interface WallSegment {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  kind: 'wall' | 'gate';
}

export const PERIMETER_WALLS: WallSegment[] = [
  // Dead-end road gates (N, S, W — East avenue stays wide open to Quận Ven Sông!)
  { id: 'gate_n', x: 0, z: -47, w: 13, d: 1.4, h: 2.6, kind: 'gate' },
  { id: 'gate_s', x: 0, z: 47, w: 13, d: 1.4, h: 2.6, kind: 'gate' },
  { id: 'gate_w', x: -46, z: 0, w: 1.4, d: 15, h: 2.6, kind: 'gate' },
  // Connecting garden walls filling corners & framing East boulevard gateway
  { id: 'wall_nw', x: -45, z: -42, w: 4, d: 12, h: 2.4, kind: 'wall' },
  { id: 'wall_ne', x: 45, z: -42, w: 4, d: 12, h: 2.4, kind: 'wall' },
  { id: 'wall_sw', x: -45, z: 42, w: 4, d: 12, h: 2.4, kind: 'wall' },
  { id: 'wall_se', x: 45, z: 42, w: 4, d: 12, h: 2.4, kind: 'wall' },
  { id: 'wall_w_mid_n', x: -46, z: -12, w: 1.4, d: 10, h: 2.4, kind: 'wall' },
  { id: 'wall_w_mid_s', x: -46, z: 12, w: 1.4, d: 10, h: 2.4, kind: 'wall' },
  { id: 'wall_e_mid_n', x: 46, z: -12.5, w: 1.4, d: 7.5, h: 2.4, kind: 'wall' },
  { id: 'wall_e_mid_s', x: 46, z: 12.5, w: 1.4, d: 7.5, h: 2.4, kind: 'wall' },
];

// Tall visual landmark visible right from spawn (neighbourhood water tower + Diliveri sign)
export const LANDMARK_TOWER = { x: 8.5, z: -40.5 };

export const TREES: PropPoint[] = [
  // Inner neighbourhood shade trees (placed off roads & alleys)
  { x: -7.5, z: 14.5, scale: 1.1 },
  { x: -18.5, z: 15.5, scale: 0.95 },
  { x: 7.5, z: -7.5, scale: 1.05 },
  { x: 20.5, z: -7.5, scale: 0.9 },
  { x: 7.5, z: 18.5, scale: 1.15 },
  { x: -29.5, z: -6.5, scale: 1.0 },
  { x: -29.5, z: 21.5, scale: 1.1 },
  { x: 21.5, z: 32.5, scale: 0.95 },
  { x: -7.5, z: -32.5, scale: 1.05 },
  { x: 22.5, z: -33.5, scale: 1.0 },
  { x: 38.5, z: 18.5, scale: 1.1 },
  { x: 38.5, z: -16.5, scale: 1.0 },
  // Outer tree grove framing horizon beyond perimeter walls
  { x: -53, z: -36, scale: 1.5 },
  { x: -54, z: -14, scale: 1.4 },
  { x: -53, z: 8, scale: 1.6 },
  { x: -54, z: 34, scale: 1.5 },
  { x: 53, z: -34, scale: 1.55 },
  { x: 52, z: -16, scale: 1.35 },
  { x: 52, z: 16, scale: 1.4 },
  { x: 54, z: 36, scale: 1.4 },
  { x: -24, z: -55, scale: 1.55 },
  { x: 0, z: -55, scale: 1.65 },
  { x: 24, z: -55, scale: 1.5 },
  { x: -22, z: 55, scale: 1.5 },
  { x: 2, z: 55, scale: 1.6 },
  { x: 26, z: 55, scale: 1.45 },
];

export const STREET_LAMPS: PropPoint[] = [
  { x: -6.2, z: -16, rotY: Math.PI / 2 },
  { x: 6.2, z: -26, rotY: -Math.PI / 2 },
  { x: -6.2, z: 18, rotY: Math.PI / 2 },
  { x: 6.2, z: 28, rotY: -Math.PI / 2 },
  { x: -22, z: -6.2, rotY: 0 },
  { x: 18, z: -6.2, rotY: 0 },
  { x: -22, z: 6.2, rotY: Math.PI },
  { x: 22, z: 6.2, rotY: Math.PI },
];

export const POWER_POLES: PropPoint[] = [
  { x: -6.4, z: -34 },
  { x: -6.4, z: -10 },
  { x: -6.4, z: 15.5 },
  { x: -6.4, z: 34 },
  { x: 6.4, z: -34 },
  { x: 6.4, z: -10 },
  { x: 6.4, z: 10 },
  { x: 6.4, z: 34 },
  { x: -30, z: -6.4 },
  { x: 30, z: -6.4 },
  { x: -30, z: 6.4 },
  { x: 30, z: 6.4 },
];

// Wire connections between power poles (index pairs into POWER_POLES)
export const WIRE_PAIRS: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [4, 5],
  [5, 6],
  [6, 7],
  [8, 1],
  [5, 9],
  [10, 2],
  [6, 11],
];

// Build collision boxes once from BUILDINGS, PERIMETER_WALLS, trees (trunks), and walkable curbs
function buildColliders(): { solids: Box2D[]; surfaces: Box2D[] } {
  const solids: Box2D[] = [];
  const surfaces: Box2D[] = [];

  for (const b of BUILDINGS) {
    solids.push({
      id: b.id,
      minX: b.x - b.w * 0.5,
      maxX: b.x + b.w * 0.5,
      minZ: b.z - b.d * 0.5,
      maxZ: b.z + b.d * 0.5,
      topY: b.h,
      solid: true,
    });
  }

  for (const w of PERIMETER_WALLS) {
    solids.push({
      id: w.id,
      minX: w.x - w.w * 0.5,
      maxX: w.x + w.w * 0.5,
      minZ: w.z - w.d * 0.5,
      maxZ: w.z + w.d * 0.5,
      topY: w.h,
      solid: true,
    });
  }

  // Tree trunk colliders (compact radius 0.35m)
  TREES.forEach((t, i) => {
    if (Math.abs(t.x) < 46 && Math.abs(t.z) < 46) {
      solids.push({
        id: `tree_${i}`,
        minX: t.x - 0.38,
        maxX: t.x + 0.38,
        minZ: t.z - 0.38,
        maxZ: t.z + 0.38,
        topY: 4.0,
        solid: true,
      });
    }
  });

  // Landmark Water Tower structural footing (x = 8.5, z = -40.5)
  solids.push({
    id: 'landmark_water_tower',
    minX: LANDMARK_TOWER.x - 1.9,
    maxX: LANDMARK_TOWER.x + 1.9,
    minZ: LANDMARK_TOWER.z - 1.9,
    maxZ: LANDMARK_TOWER.z + 1.9,
    topY: 16.5,
    solid: true,
  });

  // Utility poles & gooseneck streetlamps
  POWER_POLES.forEach((p, i) => {
    solids.push({
      id: `power_pole_${i}`,
      minX: p.x - 0.22,
      maxX: p.x + 0.22,
      minZ: p.z - 0.22,
      maxZ: p.z + 0.22,
      topY: 7.5,
      solid: true,
    });
  });

  STREET_LAMPS.forEach((l, i) => {
    solids.push({
      id: `street_lamp_${i}`,
      minX: l.x - 0.18,
      maxX: l.x + 0.18,
      minZ: l.z - 0.18,
      maxZ: l.z + 0.18,
      topY: 5.2,
      solid: true,
    });
  });

  // Walkable raised surfaces (curbs, sidewalks, alleys, plazas)
  for (let i = 0; i < ROAD_RECTS.length; i++) {
    const r = ROAD_RECTS[i];
    if (r.kind === 'sidewalk' || r.kind === 'plaza' || r.kind === 'alley') {
      surfaces.push({
        id: `surf_${i}`,
        minX: r.x - r.w * 0.5,
        maxX: r.x + r.w * 0.5,
        minZ: r.z - r.d * 0.5,
        maxZ: r.z + r.d * 0.5,
        topY: r.y,
        solid: false,
      });
    }
  }

  return { solids, surfaces };
}

const built = buildColliders();
export const SOLID_COLLIDERS: Box2D[] = built.solids;
export const WALKABLE_SURFACES: Box2D[] = built.surfaces;
