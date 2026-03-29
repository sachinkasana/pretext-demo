import ComparisonSection from "./components/ComparisonSection";
import HeroCanvas from "./components/HeroCanvas";
import PlaygroundCanvas from "./components/PlaygroundCanvas";

const whyCards = [
  {
    title: "No DOM measurement",
    body: "Pretext prepares text once, measures with the font engine, and keeps layout math out of the browser's reflow path.",
  },
  {
    title: "No layout thrashing",
    body: "The render loop only consumes cached widths and obstacle geometry. No offsetHeight. No getBoundingClientRect. No guessing after paint.",
  },
  {
    title: "Layout as a pure function",
    body: "Given text, font, width and obstacles, the result is deterministic. That makes custom interfaces easier to reason about and easier to ship.",
  },
];

export default function App() {
  return (
    <main className="relative overflow-hidden bg-[#0b0b0f] text-white">
      <HeroCanvas />

      <section
        id="why"
        className="relative px-6 py-24 sm:px-8 lg:px-12"
      >
        <div className="mx-auto max-w-6xl">
          <div className="max-w-3xl">
            <p className="section-kicker">Why This Matters</p>
            <h2 className="font-display mt-4 text-4xl font-semibold leading-tight text-white sm:text-5xl">
              Layout should be computed, not discovered after the browser blinks.
            </h2>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-white/68">
              Pretext turns multiline layout into a predictable primitive you can
              use in canvas renderers, custom editors, motion-heavy interfaces,
              and product surfaces that CSS was never designed to power.
            </p>
          </div>

          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {whyCards.map((card) => (
              <article
                key={card.title}
                className="surface-panel rounded-[28px] p-7"
              >
                <div className="h-12 w-12 rounded-2xl bg-[radial-gradient(circle_at_top,rgba(196,117,255,0.55),rgba(95,211,255,0.08))] shadow-[0_20px_60px_rgba(0,0,0,0.3)]" />
                <h3 className="mt-6 text-xl font-semibold text-white">
                  {card.title}
                </h3>
                <p className="mt-4 text-base leading-7 text-white/68">
                  {card.body}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        id="how-it-works"
        className="relative px-6 py-24 sm:px-8 lg:px-12"
      >
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <p className="section-kicker">How It Works</p>
            <h2 className="font-display mt-4 text-4xl font-semibold leading-tight text-white sm:text-5xl">
              Feed Pretext the text once. Route each row through whatever space is left.
            </h2>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-white/68">
              The engine prepares the paragraph up front, then each frame walks the
              text forward with <code>layoutNextLine</code>. Obstacles shrink the
              available horizontal segments, and the canvas renderer paints only the
              rows that fit.
            </p>

            <div className="surface-panel mt-8 overflow-hidden rounded-[30px]">
              <div className="border-b border-white/8 px-5 py-4 text-sm text-white/52">
                Conceptual row router: <code>layoutNextLine(state, segments)</code>
              </div>
              <pre className="overflow-x-auto px-5 py-6 text-sm leading-7 text-white/88">
                <code>{`const prepared = prepareWithSegments(text, font)
let cursor = { segmentIndex: 0, graphemeIndex: 0 }

for (const segment of segments) {
  const line = layoutNextLine(prepared, cursor, segment.width)
  if (!line) break

  ctx.fillText(line.text, segment.x, y)
  cursor = line.end
}`}</code>
              </pre>
            </div>
          </div>

          <div className="surface-panel relative overflow-hidden rounded-[32px] p-8">
            <div className="absolute -right-12 top-10 h-40 w-40 rounded-full bg-cyan-400/14 blur-3xl" />
            <div className="absolute -left-12 bottom-12 h-44 w-44 rounded-full bg-fuchsia-500/14 blur-3xl" />
            <div className="relative">
              <p className="text-sm font-medium uppercase tracking-[0.2em] text-white/52">
                Visual Model
              </p>

              <div className="mt-8 space-y-5">
                {[0, 1, 2, 3, 4].map((line) => (
                  <div
                    key={line}
                    className="relative h-8 overflow-hidden rounded-full bg-white/[0.04]"
                  >
                    <div
                      className="absolute inset-y-1 left-4 rounded-full bg-white/78"
                      style={{
                        width: `${line === 1 || line === 2 ? 34 : 78}%`,
                      }}
                    />
                    {(line === 1 || line === 2) && (
                      <div
                        className="absolute inset-y-0 rounded-full border border-cyan-300/30 bg-cyan-300/18 blur-[1px]"
                        style={{
                          left: "42%",
                          width: line === 1 ? "22%" : "18%",
                        }}
                      />
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-10 grid gap-4 text-sm text-white/68 sm:grid-cols-2">
                <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                  <strong className="block text-white">Text becomes rows</strong>
                  Each pass advances the cursor through the prepared paragraph.
                </div>
                <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                  <strong className="block text-white">Obstacles become shape</strong>
                  Cursor, face, or custom geometry define what horizontal space remains.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <ComparisonSection />

      <section
        id="playground"
        className="relative px-6 py-24 sm:px-8 lg:px-12"
      >
        <div className="mx-auto max-w-6xl">
          <div className="max-w-3xl">
            <p className="section-kicker">Live Playground</p>
            <h2 className="font-display mt-4 text-4xl font-semibold leading-tight text-white sm:text-5xl">
              Stress the layout engine with moving geometry.
            </h2>
            <p className="mt-6 text-lg leading-8 text-white/68">
              Toggle live inputs, inspect the available segments, and watch the
              same paragraph reflow without touching DOM layout.
            </p>
          </div>

          <div className="mt-10">
            <PlaygroundCanvas />
          </div>
        </div>
      </section>

      <section className="relative px-6 pb-24 pt-8 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-5xl">
          <div className="surface-panel overflow-hidden rounded-[36px] px-8 py-12 sm:px-12 sm:py-16">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(191,126,255,0.18),transparent_30%),radial-gradient(circle_at_bottom_right,rgba(72,214,255,0.14),transparent_34%)]" />
            <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
              <div className="max-w-3xl">
                <p className="section-kicker">Final Call</p>
                <h2 className="font-display mt-4 text-4xl font-semibold leading-tight text-white sm:text-6xl">
                  Stop letting the browser guess your layout.
                </h2>
                <p className="mt-6 text-lg leading-8 text-white/68">
                  Precompute the text. Define the obstacles. Render with intent.
                </p>
              </div>

              <a
                className="button-solid"
                href="https://github.com/sachinkasana/pretext-demo"
                rel="noreferrer"
                target="_blank"
              >
                Try Pretext
              </a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
