import type { HelperId } from "./cast";

const NAVY = "#1b1a5e";
const PIXEL = "#7fd4f0";
const BODY = "#ffffff";
const INNER = "#d5e7fb";
const LEG = "#c9def8";

function Px({ x, y, s = 3.1 }: { x: number; y: number; s?: number }) {
  return <rect x={x} y={y} width={s} height={s} rx={0.4} fill={PIXEL} />;
}

function pixels(points: [number, number][], s = 3.1) {
  return points.map(([x, y], index) => <Px key={`${x}-${y}-${index}`} x={x} y={y} s={s} />);
}

function chevronEyes(left: number, right: number, y: number) {
  return (
    <g className="char-eyes">
      {pixels([[left, y + 3], [left + 3.4, y], [left + 6.8, y + 3], [left + 10.2, y + 6]])}
      {pixels([[right, y + 6], [right + 3.4, y + 3], [right + 6.8, y], [right + 10.2, y + 3]])}
    </g>
  );
}

function roundEyes(left: number, right: number, y: number) {
  return (
    <g className="char-eyes round-eyes">
      <rect x={left} y={y} width="9" height="9" rx="1.4" fill={PIXEL} />
      <rect x={right} y={y} width="9" height="9" rx="1.4" fill={PIXEL} />
    </g>
  );
}

function smile(x: number, y: number) {
  return <g className="char-mouth">{pixels([[x, y], [x + 3.2, y + 2.6], [x + 6.4, y + 2.6], [x + 9.6, y]])}</g>;
}

function Face({ expression, cx, cy }: { expression: string; cx: number; cy: number }) {
  const left = cx - 22;
  const right = cx + 8;
  const eyeY = cy - 8;
  const mouthX = cx - 6;
  const mouthY = cy + 8;
  const sleep = expression === "sleep";
  const blink = expression === "blink" || expression === "alternateBlink";
  const talking = expression === "talk" || expression === "crest";
  const listening = expression === "listen" || expression === "tilt";
  const thinking = ["think", "focus", "trunkThink", "question", "hmm", "glasses"].includes(expression);
  const sad = expression === "sad";
  const wide = expression === "curious" || expression === "glasses";

  return (
    <g className="char-face">
      {(sleep || blink) && (
        <g className="char-eyes">
          <rect x={left} y={eyeY + 4} width="13" height="2.4" rx="1.2" fill={PIXEL} />
          <rect x={right} y={eyeY + 4} width="13" height="2.4" rx="1.2" fill={PIXEL} />
        </g>
      )}
      {!sleep && !blink && expression === "wink" && (
        <g className="char-eyes">
          <rect x={left} y={eyeY + 4} width="13" height="2.4" rx="1.2" fill={PIXEL} />
          {pixels([[right, eyeY + 3], [right + 3.4, eyeY], [right + 6.8, eyeY + 3], [right + 10.2, eyeY + 6]])}
        </g>
      )}
      {!sleep && !blink && expression === "sparkle" && (
        <g className="char-eyes sparkle-eyes">
          {pixels([[left + 4, eyeY], [left, eyeY + 4], [left + 4, eyeY + 4], [left + 8, eyeY + 4], [left + 4, eyeY + 8]])}
          {pixels([[right + 4, eyeY], [right, eyeY + 4], [right + 4, eyeY + 4], [right + 8, eyeY + 4], [right + 4, eyeY + 8]])}
        </g>
      )}
      {!sleep && !blink && expression !== "wink" && expression !== "sparkle" && wide && roundEyes(left, right, eyeY)}
      {!sleep && !blink && expression !== "wink" && expression !== "sparkle" && !wide && chevronEyes(left, right, eyeY)}
      {expression === "glasses" && (
        <g className="char-glasses" fill="none" stroke={PIXEL} strokeWidth="1.8">
          <circle cx={left + 6} cy={eyeY + 5} r="8" />
          <circle cx={right + 6} cy={eyeY + 5} r="8" />
          <path d={`M${left + 14} ${eyeY + 5}h${right - left - 14}`} />
        </g>
      )}
      {expression === "question" && (
        <g className="char-question">{pixels([[cx + 26, cy - 26], [cx + 30, cy - 30], [cx + 34, cy - 26], [cx + 30, cy - 20], [cx + 30, cy - 14]], 3.6)}</g>
      )}
      {expression === "roar" && (
        <g className="roar-lines">{pixels([[cx - 40, cy], [cx - 44, cy + 5], [cx + 36, cy], [cx + 40, cy + 5]])}</g>
      )}
      {sleep && <g className="char-mouth">{pixels([[mouthX + 2, mouthY], [mouthX + 6, mouthY]])}</g>}
      {!sleep && talking && (
        <g className="char-mouth talking-mouth">
          <rect className="talk-a" x={mouthX + 2} y={mouthY} width="9" height="3.2" rx="1.2" fill={PIXEL} />
          <rect className="talk-b" x={mouthX + 1} y={mouthY - 1} width="11" height="7" rx="1.6" fill={PIXEL} />
        </g>
      )}
      {!sleep && listening && (
        <g className="char-mouth listen-dots">
          <circle className="dot d1" cx={mouthX} cy={mouthY + 2} r="2" fill={PIXEL} />
          <circle className="dot d2" cx={mouthX + 7} cy={mouthY + 2} r="2" fill={PIXEL} />
          <circle className="dot d3" cx={mouthX + 14} cy={mouthY + 2} r="2" fill={PIXEL} />
        </g>
      )}
      {!sleep && thinking && <g className="char-mouth think-pattern">{pixels([[mouthX, mouthY], [mouthX + 4, mouthY], [mouthX + 8, mouthY], [mouthX + 2, mouthY + 4], [mouthX + 6, mouthY + 4]])}</g>}
      {!sleep && sad && <g className="char-mouth">{pixels([[mouthX, mouthY + 2.4], [mouthX + 3.2, mouthY], [mouthX + 6.4, mouthY], [mouthX + 9.6, mouthY + 2.4]])}</g>}
      {!sleep && !talking && !listening && !thinking && !sad && expression === "hmm" && (
        <g className="char-mouth">{pixels([[mouthX + 1, mouthY + 1], [mouthX + 5, mouthY + 1], [mouthX + 9, mouthY + 1]])}</g>
      )}
      {!sleep && !talking && !listening && !thinking && !sad && expression !== "hmm" && expression === "tongue" && (
        <g className="char-mouth">
          {smile(mouthX, mouthY)}
          <rect x={mouthX + 4} y={mouthY + 3.4} width="4.4" height="4.4" rx="1.2" fill={PIXEL} />
        </g>
      )}
      {!sleep && !talking && !listening && !thinking && !sad && expression !== "hmm" && expression !== "tongue" && smile(mouthX, mouthY)}
    </g>
  );
}

function BandedLeg({ x, y, h = 46 }: { x: number; y: number; h?: number }) {
  return (
    <g>
      <rect x={x} y={y} width="18" height={h} rx="8" fill={LEG} stroke={NAVY} strokeWidth="3.4" />
      <path d={`M${x + 2} ${y + 12}h14M${x + 2} ${y + 22}h14M${x + 2} ${y + 32}h14`} stroke={NAVY} strokeWidth="3" />
      <ellipse cx={x + 9} cy={y + h + 2} rx="13" ry="8" fill={BODY} stroke={NAVY} strokeWidth="3.4" />
    </g>
  );
}

function Raja({ expression }: { expression: string }) {
  const focus = expression === "focus";
  return (
    <g>
      <path className="char-tail" d="M128 118c28-4 40-28 34-52 16 14 14 42-4 56-10 8-22 10-34 6" fill={BODY} stroke={NAVY} strokeWidth="4.2" strokeLinejoin="round" />
      <path d="M142 92h16M146 106h16M138 120h16" stroke={NAVY} strokeWidth="3.4" strokeLinecap="round" />
      <ellipse cx="96" cy="128" rx="42" ry="36" fill={BODY} stroke={NAVY} strokeWidth="4.4" />
      <path d="M58 116h12M58 130h12M122 116h12M122 130h12" stroke={NAVY} strokeWidth="3.4" strokeLinecap="round" />
      <BandedLeg x={74} y={138} />
      <BandedLeg x={100} y={138} />
      <ellipse cx="62" cy="186" rx="14" ry="8" fill={BODY} stroke={NAVY} strokeWidth="3.4" />
      <ellipse cx="130" cy="186" rx="14" ry="8" fill={BODY} stroke={NAVY} strokeWidth="3.4" />
      <circle cx="96" cy="78" r="46" fill={BODY} stroke={NAVY} strokeWidth="4.6" />
      <path className={`char-ear left ${focus ? "forward" : ""}`} d="M62 48c-4-20 14-30 26-18 2 12-4 22-14 26z" fill={BODY} stroke={NAVY} strokeWidth="4.2" />
      <path d="M68 46c2-10 12-14 18-6" fill={INNER} />
      <path className={`char-ear right ${focus ? "forward" : ""}`} d="M130 48c4-20-14-30-26-18-2 12 4 22 14 26z" fill={BODY} stroke={NAVY} strokeWidth="4.2" />
      <path d="M124 46c-2-10-12-14-18-6" fill={INNER} />
      <path d="M88 40v12M96 36v16M104 40v12" stroke={NAVY} strokeWidth="3.6" strokeLinecap="round" />
      <path d="M54 74h12M54 86h12M126 74h12M126 86h12" stroke={NAVY} strokeWidth="3.4" strokeLinecap="round" />
      <rect x="58" y="60" width="76" height="42" rx="21" fill={NAVY} />
      <Face expression={expression} cx={96} cy={80} />
    </g>
  );
}

function Gaju({ expression }: { expression: string }) {
  return (
    <g>
      <ellipse className={`char-ear left ${expression === "ears" ? "wave" : ""}`} cx="42" cy="82" rx="28" ry="34" fill={BODY} stroke={NAVY} strokeWidth="4.4" />
      <ellipse cx="42" cy="82" rx="16" ry="22" fill={INNER} />
      <ellipse className={`char-ear right ${expression === "ears" ? "wave" : ""}`} cx="150" cy="82" rx="28" ry="34" fill={BODY} stroke={NAVY} strokeWidth="4.4" />
      <ellipse cx="150" cy="82" rx="16" ry="22" fill={INNER} />
      <circle cx="96" cy="80" r="44" fill={BODY} stroke={NAVY} strokeWidth="4.6" />
      <ellipse cx="96" cy="136" rx="48" ry="36" fill={BODY} stroke={NAVY} strokeWidth="4.4" />
      <rect x="58" y="62" width="76" height="40" rx="20" fill={NAVY} />
      <Face expression={expression} cx={96} cy={80} />
      <path
        className={`char-trunk ${expression === "trunkHappy" ? "wiggle" : ""} ${expression === "trunkThink" ? "tap" : ""}`}
        d="M96 100c0 16-4 26-16 32 12 4 22-2 26-16 4 14-4 26-18 30"
        fill={LEG}
        stroke={NAVY}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path d="M84 118h16M80 128h14" stroke={NAVY} strokeWidth="3" />
      <BandedLeg x={58} y={150} h={40} />
      <BandedLeg x={84} y={150} h={40} />
      <BandedLeg x={110} y={150} h={40} />
      <BandedLeg x={136} y={150} h={40} />
    </g>
  );
}

function Mira({ expression }: { expression: string }) {
  const open = expression === "fan" || expression === "happy" || expression === "sparkle";
  const feathers = open
    ? [[-62, 118], [-54, 96], [-42, 78], [42, 78], [54, 96], [62, 118]]
    : [[-54, 112], [-46, 90], [46, 90], [54, 112]];
  return (
    <g>
      <g className={`char-fan ${open ? "open" : ""}`}>
        {feathers.map(([dx, y]) => (
          <g key={`${dx}-${y}`}>
            <path d={`M96 128 L${96 + dx} ${y} L${96 + dx * 0.62} ${y + 34} Z`} fill={BODY} stroke={NAVY} strokeWidth="3.2" strokeLinejoin="round" />
            <circle cx={96 + dx * 0.78} cy={y + 12} r="7" fill={INNER} stroke={NAVY} strokeWidth="2.4" />
            <circle cx={96 + dx * 0.78} cy={y + 12} r="2.8" fill={NAVY} />
          </g>
        ))}
      </g>
      <g className={`char-crest ${expression === "crest" || expression === "talk" ? "bob" : ""}`}>
        <path d="M78 40v-14M96 36v-18M114 40v-14" stroke={NAVY} strokeWidth="3.4" strokeLinecap="round" />
        <circle cx="78" cy="22" r="6" fill={INNER} stroke={NAVY} strokeWidth="3" />
        <circle cx="96" cy="16" r="6" fill={INNER} stroke={NAVY} strokeWidth="3" />
        <circle cx="114" cy="22" r="6" fill={INNER} stroke={NAVY} strokeWidth="3" />
      </g>
      <circle cx="96" cy="78" r="40" fill={BODY} stroke={NAVY} strokeWidth="4.6" />
      <ellipse cx="96" cy="132" rx="36" ry="34" fill={BODY} stroke={NAVY} strokeWidth="4.4" />
      <rect x="60" y="60" width="72" height="40" rx="20" fill={NAVY} />
      <Face expression={expression} cx={96} cy={78} />
      <ellipse cx="96" cy="92" rx="6" ry="4" fill={LEG} />
      <BandedLeg x={78} y={156} h={36} />
      <BandedLeg x={102} y={156} h={36} />
    </g>
  );
}

function Pando({ expression }: { expression: string }) {
  return (
    <g>
      <path
        className={`char-tail ${expression === "swish" || expression === "idle" || expression === "curious" ? "swish" : ""}`}
        d="M128 140c30 6 46-12 40-36 18 16 10 46-14 56-14 6-26 2-34-4"
        fill={BODY}
        stroke={NAVY}
        strokeWidth="4.2"
      />
      <path d="M146 118c8 2 14 0 18-6M140 134c10 2 16-2 20-8M134 148c8 2 14 0 18-6" stroke={LEG} strokeWidth="8" strokeLinecap="round" />
      <path d="M146 118c8 2 14 0 18-6M140 134c10 2 16-2 20-8M134 148c8 2 14 0 18-6" stroke={NAVY} strokeWidth="3.2" fill="none" />
      <path d="M62 50c-6-22 14-32 26-18 0 12-6 22-16 26z" fill={BODY} stroke={NAVY} strokeWidth="4.2" />
      <path d="M68 48c2-10 12-14 18-6" fill={INNER} />
      <path d="M130 50c6-22-14-32-26-18 0 12 6 22 16 26z" fill={BODY} stroke={NAVY} strokeWidth="4.2" />
      <path d="M124 48c-2-10-12-14-18-6" fill={INNER} />
      <circle cx="96" cy="80" r="44" fill={BODY} stroke={NAVY} strokeWidth="4.6" />
      <ellipse cx="96" cy="136" rx="42" ry="34" fill={BODY} stroke={NAVY} strokeWidth="4.4" />
      <rect x="72" y="108" width="48" height="12" rx="6" fill={LEG} stroke={NAVY} strokeWidth="3" />
      <rect x="58" y="62" width="76" height="42" rx="21" fill={NAVY} />
      <Face expression={expression} cx={96} cy={82} />
      <BandedLeg x={70} y={148} />
      <BandedLeg x={104} y={148} />
      <ellipse cx="58" cy="196" rx="14" ry="8" fill={BODY} stroke={NAVY} strokeWidth="3.4" />
      <ellipse cx="134" cy="196" rx="14" ry="8" fill={BODY} stroke={NAVY} strokeWidth="3.4" />
    </g>
  );
}

function Ullu({ expression }: { expression: string }) {
  return (
    <g>
      <path d="M64 50c-4-20 12-28 22-14 0 12-6 20-14 24z" fill={BODY} stroke={NAVY} strokeWidth="4.2" />
      <path d="M70 48c2-8 10-12 16-4" fill={INNER} />
      <path d="M128 50c4-20-12-28-22-14 0 12 6 20 14 24z" fill={BODY} stroke={NAVY} strokeWidth="4.2" />
      <path d="M122 48c-2-8-10-12-16-4" fill={INNER} />
      <circle cx="96" cy="80" r="44" fill={BODY} stroke={NAVY} strokeWidth="4.6" />
      <ellipse cx="96" cy="136" rx="44" ry="36" fill={BODY} stroke={NAVY} strokeWidth="4.4" />
      <ellipse className={`char-wing left ${expression === "flap" ? "flap" : ""}`} cx="50" cy="136" rx="16" ry="28" fill={LEG} stroke={NAVY} strokeWidth="3.6" />
      <ellipse className={`char-wing right ${expression === "flap" ? "flap" : ""}`} cx="142" cy="136" rx="16" ry="28" fill={LEG} stroke={NAVY} strokeWidth="3.6" />
      <path d="M40 128h20M40 140h20M132 128h20M132 140h20" stroke={NAVY} strokeWidth="3" />
      <rect x="56" y="58" width="80" height="48" rx="24" fill={NAVY} />
      <Face expression={expression} cx={96} cy={80} />
      <BandedLeg x={76} y={156} h={36} />
      <BandedLeg x={100} y={156} h={36} />
    </g>
  );
}

export function CharacterArt({
  id,
  size,
  expression,
  facing = 1,
  dragging = false,
  hop = false,
}: {
  id: HelperId;
  size: number;
  expression: string;
  facing?: 1 | -1;
  dragging?: boolean;
  hop?: boolean;
}) {
  return (
    <svg
      className={`avatar char-art expr-${expression} ${dragging ? "lean" : ""} ${hop ? "hop" : ""} ${facing < 0 ? "face-left" : ""}`}
      width={size}
      height={size}
      viewBox="18 8 156 198"
      aria-hidden="true"
    >
      <ellipse className="char-shadow" cx="96" cy="202" rx="42" ry="6" fill="rgba(27,26,94,.2)" />
      <g className={`char-figure ${expression === "nod" ? "nod" : ""} ${expression === "proud" ? "proud" : ""} ${expression === "tilt" || expression === "hmm" ? "tilt" : ""}`}>
        {id === "raja" && <Raja expression={expression} />}
        {id === "gaju" && <Gaju expression={expression} />}
        {id === "mira" && <Mira expression={expression} />}
        {id === "pando" && <Pando expression={expression} />}
        {id === "ullu" && <Ullu expression={expression} />}
      </g>
    </svg>
  );
}
