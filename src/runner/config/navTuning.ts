// Navigation UI numbers (spec v2 §6): turn card, minimap, hold-to-enlarge.
export const NAV = {
  distStepM: 10, // turn card distance updates in this step
  routeNodes: 7, // route polyline length in nodes (minimap)
} as const;

export const MINIMAP = {
  smallWidthFrac: 0.22, smallMinPx: 76, smallMaxPx: 112, // small square = 22 % of screen width, clamped
  bigWidthFrac: 0.65, bigMaxPx: 300, // enlarged = 65 % of screen width
  smallAheadBlocks: 1.5, bigAheadBlocks: 3.2, // metres ahead of the courier = blocks x pitch (centre-bottom arrow)
  speedZoomOut: 0.25, speedRef: 40, // zoom out up to +25 % towards speedRef m/s (small view only)
  courierY: 0.74, // courier arrow at this fraction of the height
  redrawHz: 20,
  holdTimeScale: 0.65, // world time while the minimap is held
  holdAutoCloseSeconds: 4,
  casingPx: 6, routePx: 3.5, streetPx: 2, // line widths at the small size; x1.4 when enlarged
} as const;
