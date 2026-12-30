import { tools, studios } from "./data";
export const providers = {
  local: {
    model: "cpu-v1",
    sizes: ["Auto"],
    ratios: ["Source"],
    formats: ["png", "jpeg", "webp"],
    capabilities: ["edit", "transparent", "super-resolution"],
  },
  gemini: {
    model: "gemini-3.1-flash-image",
    sizes: ["1K", "512", "2K", "4K"],
    ratios: [
      "1:1",
      "4:5",
      "3:2",
      "2:3",
      "16:9",
      "9:16",
      "3:4",
      "4:3",
      "5:4",
      "1:4",
      "4:1",
    ],
    formats: ["png", "jpeg", "webp"],
    capabilities: ["generate", "edit", "multi-reference"],
  },
  openai: {
    model: "gpt-image-2.6-sunburst",
    sizes: ["1K"],
    ratios: ["1:1", "3:2", "2:3"],
    formats: ["png"],
    capabilities: ["generate", "edit", "multi-reference", "transparent"],
  },
};
export type Provider = keyof typeof providers;
export const views = [
  "Front",
  "Back",
  "Left side",
  "Right side",
  "Close-up",
  "Detail",
  "Lifestyle",
];
const instructions = [
  "Create a flat fabric print, following the requested motif and palette.",
  "Visualize raised stitched threadwork from the motif or sketch. Show fabric texture and stitch detail.",
  "Interpret the motif as handcrafted beadwork.",
  "Apply the style of the second image to the first design.",
  "Vary the motif while preserving the design language.",
  "Convert the design into a precise studio sketch.",
  "Flatten and clean the photographed fabric scan without changing its motif.",
  "Extend the fabric motif beyond the original edges.",
  "Improve local texture detail without inventing a new motif.",
  "Extract the garment print as a flat swatch.",
  "Repeat the motif on a regular tile, matching opposite edges.",
  "Recolor only the fabric and preserve surface detail.",
  "Create a repeat tile. Align opposing edges and avoid frames.",
  "Show the supplied garment on an adult female model.",
  "Show the supplied garment on an adult male model.",
  "Dress the authorized adult in image two in the exact garment from image one. Preserve facial identity and body proportions.",
  "Photograph the supplied saree on an adult model with natural draping.",
  "Photograph the kurta on an adult model.",
  "Show all matching pieces of the supplied outfit on an adult model.",
  "Direct a fashion editorial shoot of this outfit.",
  "Change the pose of the adult model, preserving face and outfit.",
  "Replace only the background and match contact shadows.",
  "Photograph the supplied product professionally.",
  "Produce a single catalogue frame. Use the extra reference for unseen surfaces. Never invent markings.",
  "Isolate the product on a transparent alpha background, retaining fine edges.",
  "Upscale faithfully using a dedicated super-resolution engine.",
  "Change only the specified product color.",
  "Improve exposure and product texture.",
  "Produce a commercial product variant for this series.",
  "Render a product video.",
];
export function estimate(provider: Provider, size: string, inputs: number) {
  if (provider === "local") return 0;
  return (
    (provider === "openai"
      ? 60
      : ({ 512: 45, "1K": 67, "2K": 101, "4K": 151 } as Record<string, number>)[
          size
        ]) +
    10 +
    inputs * 5
  );
}
export const registry = tools.map((t, n) => {
  const fashion = t.i === 1,
    emb = n === 1,
    catalog = n === 23;
  const controls: Record<string, string[]> =
    t.i === 0
      ? emb
        ? {
            Technique: [
              "Sketch to embroidery",
              "Image to embroidery",
              "Floral",
              "Thread work",
              "Zari",
              "Chikankari inspired",
              "Sequins",
              "Traditional",
              "Modern",
            ],
            Density: ["Light", "Medium", "Dense"],
            Fabric: ["Silk", "Cotton", "Linen", "Velvet"],
            Texture: ["Raised", "Smooth", "Metallic"],
          }
        : {
            Design: [
              "Floral",
              "Geometric",
              "Abstract",
              "Traditional Indian",
              "Digital print",
              "Seamless repeat",
              "Fabric texture",
              "Color variation",
            ],
            Density: ["Sparse", "Balanced", "Dense"],
            Repeat: ["Small", "Medium", "Large"],
          }
      : fashion
        ? {
            Appearance: ["Reference adult", "Adult female", "Adult male"],
            Styling: ["Indian", "International"],
            Pose: ["Front", "Back", "Side", "Full body", "Close-up"],
            Background: [
              "Studio",
              "Outdoor",
              "Premium catalogue",
              "Original",
              "White",
              "Lifestyle",
            ],
            Lighting: ["Softbox", "Daylight", "Dramatic"],
          }
        : {
            Product: [
              "General",
              "Fashion",
              "Perfume",
              "Cosmetics",
              "Handbag",
              "Shoes",
              "Jewellery",
              "Home decor",
            ],
            Background: ["White", "Studio", "Outdoor", "Lifestyle", "Original"],
            Lighting: ["Softbox", "Natural", "Product shadow"],
            Composition: ["Centered", "Editorial", "Flat lay"],
            Angle: ["Front", "Overhead", "Three quarter"],
          };
  if (n === 24) delete controls.Background;
  if (
    !controls[t.opts[0]] &&
    ![13, 14, 15, 16, 17, 18, 19, 23, 24, 25, 29].includes(n)
  )
    controls[t.opts[0]] = t.opts.slice(1);
  if (n === 13 || n === 14)
    controls.Appearance = [n === 13 ? "Adult female" : "Adult male"];
  const supported: Provider[] = [25, 29].includes(n)
    ? []
    : n === 24
      ? ["openai"]
      : ["gemini", "openai"];
  const operations: Record<number, string[]> = {
    24: ["Transparent", "White", "Lilac", "Black"],
    25: ["2x", "4x"],
    27: [
      "Enhance",
      "Resize 512",
      "Resize 1024",
      "Square crop",
      "Compress",
      "JPEG",
      "WebP",
      "PNG",
    ],
  };
  const local = !!operations[n];
  if (local) supported.splice(0, supported.length, "local");
  const required = [3, 15].includes(n) ? 2 : [0, 1, 12].includes(n) ? 0 : 1;
  return {
    ...t,
    id: t.slug,
    category: studios[t.i],
    description: instructions[n],
    promptTemplate: instructions[n],
    required,
    local,
    optionalReferences: local ? 0 : catalog ? 3 : 1,
    controls: local
      ? ({ Operation: operations[n] } as Record<string, string[]>)
      : controls,
    catalog,
    emb,
    tryOn: n === 15,
    providers: supported,
    capability:
      n === 25
        ? "super-resolution"
        : n === 29
          ? "video"
          : n === 24
            ? "transparent"
            : required === 2
              ? "multi-reference"
              : required
                ? "edit"
                : "generate",
    ratios: providers.gemini.ratios,
    resolutions: supported.length ? providers[supported[0]].sizes : [],
    creditCost: 1,
    maxOutputs: local ? 1 : 4,
    enabled: false,
    estimatedProviderCost: estimate("gemini", "1K", required) / 1000,
  };
});
export type Tool = (typeof registry)[number];
