export function FAQ() {
  return (
    <>
      {[
        [
          "What can I upload?",
          "Choose a JPEG, PNG or WebP image up to 20 MB by default that you have permission to use.",
        ],
        [
          "Where are my images stored?",
          "Previews stay local until you choose Upload. Saved images are private and available from the dashboard.",
        ],
        [
          "Can I generate images now?",
          "You can preview inputs and prepare settings. Generation requires an AI provider connection.",
        ],
      ].map(([q, a]) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </>
  );
}
export function Pricing() {
  return (
    <>
      <p>
        Plan prices and credit allowances will be announced before launch.
        Purchases are currently disabled.
      </p>
      <Link href="/contact">Contact us →</Link>
    </>
  );
}

import Link from "next/link";
