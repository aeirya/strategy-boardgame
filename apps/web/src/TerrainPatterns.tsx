import { paintedGround, paintedSize } from "./paintedGround";

/**
 * Ground is drawn as material, not as symbols: tileable noise, shaped per terrain,
 * with a few darker and lighter grains. The sea keeps its drawn waves.
 */
type Grain = {
  id: string;
  /** Noise frequency across and down; unequal values stretch the grain into streaks. */
  frequency: [number, number];
  octaves: number;
  /** How strong the dark and light grains are. */
  dark: number;
  light: number;
  /** Ink only the thin seams of the noise, as lines. */
  cracks?: boolean;
  angle?: number;
};

const grains: Grain[] = [
  { id: "snow", frequency: [0.03, 0.03], octaves: 3, dark: 0.15, light: 0.8 },
  // Thin bright cracks.
  { id: "ice", frequency: [0.022, 0.022], octaves: 1, dark: 0, light: 1, cracks: true },
  // Furrows.
  { id: "field", frequency: [0.02, 0.18], octaves: 2, dark: 0.5, light: 0.35 },
  // Long dune ridges.
  { id: "sand", frequency: [0.008, 0.055], octaves: 1, dark: 0.6, light: 0.8, angle: -18 },
  // Heavy broken stone.
  { id: "peaks", frequency: [0.022, 0.03], octaves: 5, dark: 1, light: 0.75 },
  // Short upright blades.
  { id: "grass", frequency: [0.28, 0.05], octaves: 2, dark: 0.7, light: 0.45 },
  // Long slanting strokes.
  { id: "steppe", frequency: [0.012, 0.2], octaves: 2, dark: 0.6, light: 0.55, angle: -40 },
  // Clumped canopy.
  { id: "forest", frequency: [0.085, 0.085], octaves: 2, dark: 1, light: 0.4 },
  // Broad wet streaks.
  { id: "marsh", frequency: [0.008, 0.1], octaves: 2, dark: 0.35, light: 0.9 },
  // Dark fissures.
  { id: "rock", frequency: [0.028, 0.028], octaves: 2, dark: 1, light: 0, cracks: true },
  // Small worn cobbles.
  { id: "paving", frequency: [0.075, 0.075], octaves: 1, dark: 0.7, light: 0.2, cracks: true }
];

const tile = 256;

function grainImage({ frequency: [x, y], octaves, dark, light, cracks }: Grain) {
  const noise = `<feTurbulence type="${cracks ? "turbulence" : "fractalNoise"}" baseFrequency="${x} ${y}" numOctaves="${octaves}" stitchTiles="stitch"/>`;
  const layer = (id: string, rgb: string, slope: number, offset: number) =>
    `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">${noise}<feColorMatrix values="${rgb} ${slope} 0 0 0 ${offset}"/></filter><rect width="100%" height="100%" filter="url(#${id})"/>`;
  // Only the upper and lower tails of the noise are inked, so most of the ground stays plain.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tile}" height="${tile}">`
    // Seams are where turbulence is near zero; grain is the upper and lower tails of smooth noise.
    + layer("d", "0 0 0 0 0.12 0 0 0 0 0.08 0 0 0 0 0.04", (cracks ? -14 : 5) * dark, (cracks ? 1.1 : -2.6) * dark)
    + layer("l", "0 0 0 0 1 0 0 0 0 0.95 0 0 0 0 0.82", (cracks ? -14 : -5) * light, (cracks ? 1.1 : 2.4) * light)
    + "</svg>";
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const images = grains.map((grain) => ({ id: grain.id, angle: grain.angle, href: grainImage(grain) }));

export function TerrainPatterns() {
  return (
    <>
      {images.map(({ id, angle, href }) => (
        <pattern key={id} id={`${id}Texture`} width={tile} height={tile} patternUnits="userSpaceOnUse" patternTransform={angle ? `rotate(${angle})` : undefined}>
          <image href={href} width={tile} height={tile} />
        </pattern>
      ))}
      {paintedGround.map(({ id, href }) => (
        <pattern key={`paint-${id}`} id={`${id}Paint`} width={paintedSize} height={paintedSize} patternUnits="userSpaceOnUse">
          <image href={href} width={paintedSize} height={paintedSize} />
        </pattern>
      ))}
      <pattern id="waveTexture" width="71.3" height="49.6" patternUnits="userSpaceOnUse">
        <path fill="none" stroke="rgba(190, 236, 250, 0.45)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" d="M2,11 C8,5 14,17 20,11 S32,17 38,11 M10,25 C16,19 22,31 28,25 S40,31 46,25" />
      </pattern>
      {/* Lets a land texture show in a soft patch that fades out, with no tile edges. */}
      <radialGradient id="patchFade">
        <stop offset="0.55" stopColor="white" />
        <stop offset="1" stopColor="black" />
      </radialGradient>
      <mask id="softPatch" maskContentUnits="objectBoundingBox">
        <rect width="1" height="1" fill="url(#patchFade)" />
      </mask>
    </>
  );
}
