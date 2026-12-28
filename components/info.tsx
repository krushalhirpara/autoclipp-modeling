export function FAQ() {
  return (
    <>
      {[
        [
          "What can I upload?",
          "Choose a JPEG, PNG or WebP image up to 10 MB that you have permission to use.",
        ],
        [
          "Where are my images stored?",
          "This preview keeps uploads in your browser memory. Reset or leave the page to clear them.",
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
