# Registry

lib/registry.ts enriches the 30 original route definitions from lib/data.ts. Tool IDs equal slugs. Each entry supplies controls, prompt instructions, provider support, input counts, resolutions, ratios, output limits, capability and initial cost. Stored overrides live in server-only aiConfig. Tool exposure requires all gates. No tools are enabled by default.

- Textile design, embroidery concepts and seamless pattern concepts accept a prompt without an image. Other textile workflows accept a source, with two required for style transfer. Inspect the tiling preview manually. No machine files or seam guarantee.
- Fashion uses an adult garment source and optional appearance reference. Virtual try-on requires two images and authorized use. This is generative editing. Facial and garment accuracy require evaluation against representative consented examples.
- Product photography, background changes, catalogue views and color variants use existing-product inputs. Supply reference views for hidden details. Four views maximum in one job. Use additional jobs for larger catalogues.
- Transparent background removal is restricted to the OpenAI alpha-capable path. White backgrounds are opaque. Image Upscaler and AI Product Video have no enabled adapters. Do not market native image generation as super-resolution.
- Native Gemini requests are 512 px, 1K, 2K or 4K. Always use the stored pixel dimensions to assess actual output. OpenAI uses explicit supported pixel sizes. No 8K or specialized try-on quality claims.