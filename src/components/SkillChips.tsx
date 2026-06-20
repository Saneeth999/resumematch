/**
 * SkillChips.tsx — Categorised chip/tag lists for missing skills
 *
 * Renders two visually distinct sections:
 *   - Missing Hard Skills  (indigo style)
 *   - Missing Soft Skills  (violet style)
 *
 * Formatting issues are now handled by FormattingIssues.tsx.
 * Each section is shown only when non-empty.
 */

interface SkillChipsProps {
  hardSkills: string[];
  softSkills: string[];
}

interface ChipSectionProps {
  title: string;
  icon: React.ReactNode;
  items: string[];
  chipClass: string;
  dotColor: string;
  delay: number;
}

function ChipSection({ title, icon, items, chipClass, dotColor, delay }: ChipSectionProps) {
  if (items.length === 0) return null;
  return (
    <div
      className="animate-fade-up"
      style={{ animationDelay: `${delay}ms`, animationFillMode: 'both' }}
    >
      <div className="flex items-center gap-2 mb-3">
        <span className="text-base">{icon}</span>
        <h3 className="text-sm font-semibold text-slate-300">{title}</h3>
        <span
          className="ml-auto text-xs font-bold px-2 py-0.5 rounded-full"
          style={{ background: dotColor + '22', color: dotColor }}
        >
          {items.length}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {items.map((item, i) => (
          <span
            key={`${item}-${i}`}
            className={`chip ${chipClass}`}
            style={{
              animationDelay: `${delay + i * 40}ms`,
              animationFillMode: 'both',
            }}
          >
            {/* dot indicator */}
            <span
              className="w-1.5 h-1.5 rounded-full flex-shrink-0"
              style={{ background: dotColor }}
            />
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function SkillChips({ hardSkills, softSkills }: SkillChipsProps) {
  const allEmpty = hardSkills.length === 0 && softSkills.length === 0;

  if (allEmpty) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center animate-fade-up">
        <div className="text-4xl">🎉</div>
        <p className="text-emerald-400 font-semibold">No skill gaps detected!</p>
        <p className="text-slate-500 text-sm">Your resume covers the key requirements well.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ChipSection
        title="Missing Hard Skills"
        icon={
          <svg className="w-4 h-4 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        }
        items={hardSkills}
        chipClass="chip-hard"
        dotColor="#818cf8"
        delay={0}
      />

      <ChipSection
        title="Missing Soft Skills"
        icon={
          <svg className="w-4 h-4 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        }
        items={softSkills}
        chipClass="chip-soft"
        dotColor="#c084fc"
        delay={120}
      />
    </div>
  );
}
