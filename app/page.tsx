import { Directory, Example } from "@/components/site";
import { Button } from "@/components/ui/button";
import { ArrowRight, Sparkles, CirclePlay } from "lucide-react";
import { studios } from "@/lib/data";
import { FAQ, Pricing } from "@/components/info";
export default function Home() {
  return (
    <>
      <div className="wash">
        <section className="wrap hero">
          <div>
            <span className="pill">
              <Sparkles size={16} /> AI-powered creative studio
            </span>
            <h1>
              Transform Your
              <br /> Ideas Into <em>Reality.</em>
            </h1>
            <p>
              Design textiles, create AI fashion models and turn product photos
              into stunning e-commerce catalogues. All in one studio.
            </p>
            <div className="row">
              <Button asChild>
                <Link href="/tools">
                  Explore AI Tools <ArrowRight size={19} />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="#how">
                  <CirclePlay size={20} />
                  How It Works
                </Link>
              </Button>
            </div>
          </div>
          <Example />
        </section>
      </div>
      <section className="wrap">
        <div className="row between">
          <h2>Popular AI Tools</h2>
          <Link href="/tools">View all tools →</Link>
        </div>
        <Directory popular />
      </section>
      <section className="wrap grid3">
        {[
          "Textile Design Studio",
          "AI Fashion Model Studio",
          "E-commerce Catalogue Studio",
        ].map((s, i) => (
          <article className="panel" key={s}>
            <h3>{s}</h3>
            <p>
              {
                [
                  "Explore motifs, thread finishes and seamless repeats before sampling.",
                  "Plan poses, backgrounds and outfits from a garment photo.",
                  "Prepare consistent product shots for your storefront.",
                ][i]
              }
            </p>
            <Link href={"/tools?s=" + i}>Open {studios[i]} →</Link>
          </article>
        ))}
      </section>
      <section id="how" className="wrap">
        <h2>How It Works</h2>
        <div className="grid3">
          {[
            "Choose a studio tool",
            "Upload and preview an image",
            "Set the style and output size",
          ].map((s, i) => (
            <h3 key={s}>
              <em>0{i + 1} </em>
              {s}
            </h3>
          ))}
        </div>
        <p>Generation and downloads will be available once AI is connected.</p>
        <h2>Studio benefits</h2>
        <p>
          Keep source photos private during setup, compare the example with its
          original and plan output formats across all three studios.
        </p>
        <h2>Pricing</h2>
        <Pricing />
        <h2>Frequently asked questions</h2>
        <FAQ />
        <h2>Start with your own image</h2>
        <Button asChild>
          <Link href="/tools">Find a tool →</Link>
        </Button>
      </section>
    </>
  );
}

import Link from "next/link";
