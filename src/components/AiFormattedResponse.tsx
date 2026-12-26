import React from 'react';
import {
  Sparkles,
  Terminal,
  AlertTriangle,
  CheckCircle2,
  Languages,
  Copy,
  Check,
} from 'lucide-react';

interface AiFormattedResponseProps {
  text: string;
  modelUsed?: string;
  title?: string;
}

/**
 * Renders inline bold (**text**) and inline code (`CMD`) as clean UI elements.
 */
function renderInline(line: string): React.ReactNode {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, idx) => {
    if (tok.startsWith('**') && tok.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/30 font-mono text-[11px] text-cyan-300"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{tok}</React.Fragment>;
  });
}

interface ParsedSection {
  heading: string;
  kind: 'ANSWER' | 'STEPS' | 'MALAYALAM' | 'WARNING' | 'CODE' | 'GENERAL';
  lines: string[];
}

function classifyHeading(h: string): ParsedSection['kind'] {
  const low = h.toLowerCase();
  if (low.includes('malayalam') || low.includes('മലയാളം')) return 'MALAYALAM';
  if (low.includes('warn') || low.includes('trap') || low.includes('avoid') || low.includes('mistake')) {
    return 'WARNING';
  }
  if (low.includes('step') || low.includes('autocad') || low.includes('command') || low.includes('fix')) {
    return 'STEPS';
  }
  if (low.includes('answer') || low.includes('summary') || low.includes('direct') || low.includes('rule')) {
    return 'ANSWER';
  }
  return 'GENERAL';
}

function parseSections(raw: string): ParsedSection[] {
  const cleaned = raw.replace(/\r\n/g, '\n').trim();
  const lines = cleaned.split('\n');
  const sections: ParsedSection[] = [];
  let current: ParsedSection = { heading: '', kind: 'ANSWER', lines: [] };
  let inCodeBlock = false;
  let codeLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      if (!inCodeBlock) {
        if (current.lines.length > 0 || current.heading) {
          sections.push(current);
          current = { heading: '', kind: 'GENERAL', lines: [] };
        }
        inCodeBlock = true;
        codeLines = [];
      } else {
        inCodeBlock = false;
        sections.push({ heading: 'AutoCAD / LISP Snippet', kind: 'CODE', lines: codeLines });
        codeLines = [];
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(rawLine);
      continue;
    }

    // Detect markdown headings (### Title) or standalone bold headings (**Title:**)
    const hMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    const boldHeadingMatch =
      !hMatch && trimmed.match(/^\*\*([^*]{3,65}):?\*\*:?$/);

    if (hMatch || boldHeadingMatch) {
      if (current.lines.length > 0 || current.heading) {
        sections.push(current);
      }
      const title = (hMatch ? hMatch[1] : boldHeadingMatch![1]).replace(/:$/, '').trim();
      current = { heading: title, kind: classifyHeading(title), lines: [] };
      continue;
    }

    if (trimmed === '---' || trimmed === '***') continue;
    if (trimmed) current.lines.push(trimmed);
  }

  if (current.lines.length > 0 || current.heading) {
    sections.push(current);
  }
  return sections;
}

export const AiFormattedResponse: React.FC<AiFormattedResponseProps> = ({
  text,
  modelUsed,
  title = 'AI Precision Guide',
}) => {
  const [copied, setCopied] = React.useState(false);
  const sections = React.useMemo(() => parseSections(text), [text]);

  const handleCopyAll = () => {
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="rounded-2xl border border-violet-500/35 bg-[#0a1020]/95 overflow-hidden shadow-lg">
      {/* Header Strip */}
      <div className="px-4 py-2.5 bg-gradient-to-r from-violet-950/70 via-slate-900 to-cyan-950/40 border-b border-slate-800/90 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-violet-200">
          <Sparkles className="w-3.5 h-3.5 text-violet-400" />
          <span>{title}</span>
        </div>
        <div className="flex items-center gap-2">
          {modelUsed && (
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-400">
              {modelUsed}
            </span>
          )}
          <button
            onClick={handleCopyAll}
            className="p-1 rounded-md hover:bg-slate-800 text-slate-400 hover:text-white transition"
            title="Copy response"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Structured Sections */}
      <div className="p-4 space-y-3 text-xs leading-relaxed">
        {sections.map((sec, sIdx) => {
          if (sec.kind === 'CODE') {
            return (
              <div
                key={sIdx}
                className="rounded-xl bg-[#050811] border border-slate-800 p-3 font-mono text-[11px] text-emerald-300 overflow-x-auto"
              >
                <div className="text-[10px] text-slate-500 uppercase mb-1.5">{sec.heading}</div>
                <pre className="whitespace-pre">{sec.lines.join('\n')}</pre>
              </div>
            );
          }

          const cardStyle =
            sec.kind === 'MALAYALAM'
              ? 'bg-cyan-950/30 border-cyan-500/35'
              : sec.kind === 'WARNING'
              ? 'bg-rose-950/25 border-rose-500/35'
              : sec.kind === 'STEPS'
              ? 'bg-slate-950/85 border-emerald-500/25'
              : 'bg-slate-950/75 border-slate-800/90';

          const icon =
            sec.kind === 'MALAYALAM' ? (
              <Languages className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            ) : sec.kind === 'WARNING' ? (
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            ) : sec.kind === 'STEPS' ? (
              <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
            );

          const headingColor =
            sec.kind === 'MALAYALAM'
              ? 'text-cyan-300'
              : sec.kind === 'WARNING'
              ? 'text-rose-300'
              : sec.kind === 'STEPS'
              ? 'text-emerald-300'
              : 'text-violet-200';

          return (
            <div key={sIdx} className={`rounded-xl border p-3.5 space-y-2 ${cardStyle}`}>
              {sec.heading && (
                <div className={`font-bold text-[11px] uppercase tracking-wide flex items-center gap-1.5 ${headingColor}`}>
                  {icon}
                  <span>{sec.heading}</span>
                </div>
              )}

              <div className="space-y-1.5">
                {sec.lines.map((line, lIdx) => {
                  const numMatch = line.match(/^(\d+)[.)]\s+(.+)$/);
                  if (numMatch) {
                    return (
                      <div key={lIdx} className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {numMatch[1]}
                        </span>
                        <span className="text-slate-200 flex-1">{renderInline(numMatch[2])}</span>
                      </div>
                    );
                  }

                  const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
                  if (bulletMatch) {
                    return (
                      <div key={lIdx} className="flex items-start gap-2 pl-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0 mt-1.5" />
                        <span className="text-slate-200 flex-1">{renderInline(bulletMatch[1])}</span>
                      </div>
                    );
                  }

                  return (
                    <p
                      key={lIdx}
                      className={sec.kind === 'MALAYALAM' ? 'text-cyan-100' : 'text-slate-200'}
                    >
                      {renderInline(line)}
                    </p>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
