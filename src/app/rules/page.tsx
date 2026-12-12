const rules = [
  "Be gentle with Peppermint. We want him to be able to make it through another Christmas.",
  "Keep Peppermint outside, fully visible from the street, and easily accessible at all times. If you need extra tools, he’s NOT easily accessible! No obstacles or barriers that would make Peppermint hard to get to.",
  "Watch the cord. Please be careful when moving Peppermint and make sure his cord doesn’t get caught on anything. PLEASE no wrapping it around objects. Also, be careful when unplugging Peppermint.",
  "Peppermint must stay within the Bloomfield Heights boundary.",
  "If you're caught stealing Peppermint, return him to his prior spot and wait 12 hours - if you make it to the sidewalk, you’re SAFE!",
  "You MUST be caught person to person. For example, it doesn't count if they speak through the Ring doorbell, flash porch lights, etc...",
  "Peppermint is the ONLY thing up for grabs! Please leave other belongings alone.",
  "Respect all property - no damage left behind.",
  "Kids under 14 must heist with an adult.",
  "No trespassing on anyone else's property! Stick to the sidewalks and the property of those holding Peppermint. It may scare neighbors who aren't playing.",
  "The game officially ends on December 24th at 10:00 am.",
];

export default function RulesPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Header */}
      <div className="page-head">
        <p className="text-white/70 text-sm uppercase tracking-widest mb-3">
          How to Play
        </p>
        <h1 className="text-4xl font-light text-white mb-8">
          Rules
        </h1>
      </div>

      <div className="card-christmas p-5 sm:p-8">
        <ol className="space-y-6 text-white/80">
          {rules.map((rule, index) => (
            <li key={rule} className="flex gap-4">
              <span className="flex-shrink-0 w-8 h-8 rounded-full bg-[#bc3446] flex items-center justify-center text-white text-sm font-medium">
                {index + 1}
              </span>
              <p className="flex-1 pt-1">{rule}</p>
            </li>
          ))}
        </ol>
      </div>

      <section className="card-christmas mt-6 p-5 sm:p-8" aria-labelledby="prizes">
        <h2 id="prizes" className="text-2xl text-white mb-4">Prizes</h2>
        <ul className="list-disc pl-5 space-y-3 text-white/90">
          <li>
            The family with the most documented steals wins <strong className="text-[#ffdb98]">$25</strong>. If families tie, the prize goes to the tied family that held Peppermint for the longest total time.
          </li>
          <li>
            The family holding Peppermint when the game ends on December 24th at 10:00 am also wins <strong className="text-[#ffdb98]">$25</strong>.
          </li>
        </ul>
      </section>

      {/* Happy Heisting */}
      <div className="text-center mt-12">
        <p className="text-5xl font-light">
          <span className="text-white">Happy </span>
          <span className="text-[#c41e3a]">Heisting!</span>
        </p>
        <p className="text-white/40 text-sm mt-2">✦ ✦ ✦</p>
      </div>
    </div>
  );
}
