export const studios = ["Textile Studio", "Model Studio", "Catalogue Studio"];
export const tools = [
  [
    "AI Design Studio|Style|Floral|Geometric",
    "AI Embroidery Studio|Stitch|Satin|Chain",
    "AI Beads Studio|Finish|Pearl|Crystal",
    "AI Style Transfer|Intensity|Soft|Strong",
    "AI Design Variations|Variation|Motif|Palette",
    "AI Sketch Studio|Medium|Pencil|Ink",
    "AI Clean Scan Studio|Cleanup|Creases|Shadows",
    "AI Design Extend|Direction|Vertical|Horizontal",
    "AI Sharp Detail|Detail|Edges|Texture",
    "AI Garment to Design|Area|Border|All over",
    "AI Pattern Repeat|Repeat|Grid|Half drop",
    "AI Fabric Color Changer|Tone|Warm|Cool",
    "AI Seamless Pattern Generator|Tile|Straight|Brick",
  ],
  [
    "AI Female Model",
    "AI Male Model",
    "AI Virtual Try-On",
    "AI Saree Modeling",
    "AI Kurta Modeling",
    "AI Co-ord Set Modeling",
    "AI Fashion Photoshoot",
    "AI Pose Generator|Pose|Standing|Seated",
    "AI Background Changer|Scene|Garden|Studio",
  ],
  [
    "AI Product Photography|Lighting|Sunlight|Softbox",
    "AI Catalogue Generator|Layout|Grid|Feature",
    "Background Remover|Backdrop|Transparent|White",
    "Image Upscaler|Scale|2x|4x",
    "Product Color Changer|Color|Red|Blue",
    "Product Photo Enhancer|Adjust|Light|Contrast",
    "Bulk Image Generator|Variation|Scene|Angle",
    "AI Product Video|Motion|Orbit|Zoom",
  ],
].flatMap((list, i) =>
  list.map((item) => {
    const [name, ...opts] = item.split("|");
    return {
      name,
      i,
      slug: name.toLowerCase().replaceAll(" ", "-"),
      opts: opts.length ? opts : ["Setting", "Studio", "Outdoor"],
    };
  }),
);
export const pages: Record<string, string> = {
  tools: "Explore AI Tools",
  pricing: "Pricing",
  login: "Login",
  signup: "Sign up",
  "forgot-password": "Forgot password",
  about: "About us",
  contact: "Contact us",
  faq: "Frequently asked questions",
  privacy: "Privacy policy",
  terms: "Terms and conditions",
  refund: "Refund and cancellation policy",
};
export const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
