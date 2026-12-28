export function PartyCave({ id }: { id: string }) {
  const u = `party-cave-${id}`;
  return (
    <g
      fill="none"
      stroke="rgb(48 31 24)"
      strokeWidth=".4"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <linearGradient
          id={`${u}-rock`}
          x1="0"
          y1="8"
          x2="0"
          y2="86"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="rgb(212 117 51)" />
          <stop offset=".34" stopColor="rgb(185 88 48)" />
          <stop offset=".64" stopColor="rgb(139 59 55)" />
          <stop offset=".82" stopColor="rgb(105 46 57)" />
          <stop offset="1" stopColor="rgb(78 34 55)" />
        </linearGradient>
        <linearGradient
          id={`${u}-tunnel`}
          x1="0"
          y1="55"
          x2="0"
          y2="81"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="rgb(71 43 41)" />
          <stop offset=".55" stopColor="rgb(52 32 35)" />
          <stop offset="1" stopColor="rgb(38 25 31)" />
        </linearGradient>
        <linearGradient
          id={`${u}-wood`}
          x1="0"
          y1="57"
          x2="0"
          y2="83"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="rgb(96 63 41)" />
          <stop offset=".5" stopColor="rgb(75 47 34)" />
          <stop offset="1" stopColor="rgb(56 36 28)" />
        </linearGradient>
        <radialGradient id={`${u}-glow`}>
          <stop offset="0" stopColor="rgb(239 186 105)" stopOpacity=".38" />
          <stop offset=".55" stopColor="rgb(208 137 72)" stopOpacity=".17" />
          <stop offset="1" stopColor="rgb(145 81 47)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect
        x="0"
        y="8"
        width="100"
        height="78"
        fill={`url(#${u}-rock)`}
        stroke="none"
      />
      <path
        d="M0 8H100V20C92 24 84 20 76 24C68 27 60 21 52 24C44 27 36 21 28 24C20 27 11 24 0 26Z"
        fill="rgb(234 150 68)"
        stroke="none"
      />
      <path
        d="M0 26C11 24 20 27 28 24C36 21 44 27 52 24C60 21 68 27 76 24C84 20 92 24 100 20V26C92 30 84 26 76 30C68 33 60 27 52 30C44 33 36 27 28 30C20 33 11 30 0 32Z"
        fill="rgb(206 102 46)"
        opacity=".8"
        stroke="none"
      />
      <path
        d="M2 12C18 9 34 13 51 10C68 7 84 11 98 9"
        stroke="rgb(255 203 105)"
        strokeWidth="2"
        opacity=".5"
      />
      <path
        d="M4 18C20 15 37 19 53 16C69 13 84 17 96 15"
        stroke="rgb(177 88 41)"
        strokeWidth="1"
        opacity=".55"
      />
      <path
        d="M0 31C12 27 23 34 35 30C47 26 57 33 69 29C81 25 91 32 100 28V45C90 49 80 42 68 46C56 50 46 43 34 47C22 51 12 44 0 48Z"
        fill="rgb(162 73 44)"
        opacity=".72"
        stroke="none"
      />
      <path
        d="M0 45C12 41 22 48 34 44C46 40 56 47 68 43C80 39 90 46 100 42V47C89 51 80 44 68 48C56 52 46 45 34 49C22 53 12 46 0 50Z"
        fill="rgb(137 58 38)"
        opacity=".55"
        stroke="none"
      />
      <path
        d="M0 50C10 46 21 53 33 49C45 45 55 52 67 48C79 44 90 51 100 47V61C90 57 79 64 67 60C55 56 45 63 33 59C21 55 10 62 0 58Z"
        fill="rgb(133 57 48)"
        opacity=".8"
        stroke="none"
      />
      <path
        d="M0 62C11 58 22 65 34 61C46 57 55 64 67 60C79 56 90 63 100 59V86H0Z"
        fill="rgb(88 39 52)"
        opacity=".9"
        stroke="none"
      />
      <path
        d="M0 73C12 69 24 76 36 72C48 68 57 75 69 71C81 67 91 74 100 70V86H0Z"
        fill="rgb(58 34 43)"
        opacity=".75"
        stroke="none"
      />
      <path
        d="M0 26C7 31 3 38 8 44C3 49 9 56 4 62C8 68 3 74 7 81H0Z"
        fill="rgb(64 36 42)"
        opacity=".4"
        stroke="none"
      />
      <path
        d="M100 20C93 26 97 33 92 39C97 46 91 52 96 59C92 65 98 72 94 80H100Z"
        fill="rgb(62 35 43)"
        opacity=".4"
        stroke="none"
      />
      <g stroke="none" opacity=".18">
        {Array.from({ length: 48 }, (_, i) => (
          <path
            key={i}
            transform={`translate(${(i * 71 + 9) % 99} ${13 + ((i * 37) % 68)}) rotate(${((i * 11) % 40) - 20}) scale(${0.35 + ((i * 7) % 11) / 10})`}
            d="M-1 0 .3 -.9 2 -.5 .8 .1Z M2.5 .3 3 .6 2.1 .7Z"
            fill={i % 3 ? "rgb(65 24 30)" : "rgb(255 184 99)"}
          />
        ))}
      </g>
      <g opacity=".70">
        <path
          d="M18 81C30 76 70 76 82 81C70 86 30 86 18 81Z"
          fill="rgb(50 30 37)"
          opacity=".35"
          stroke="none"
        />
        <path
          d="M36 81V69C36 60 42 55 50 55C58 55 64 60 64 69V81Z"
          fill={`url(#${u}-tunnel)`}
        />
        <path
          d="M40 81V69C40 63 44 59 50 59C56 59 60 63 60 69V81Z"
          fill="rgb(45 28 33)"
          opacity=".92"
        />
        <path
          d="M36 69C36 60 42 55 50 55C58 55 64 60 64 69"
          stroke="rgb(119 78 48)"
          strokeWidth="1.2"
          opacity=".65"
        />
        <path d="M33 57H67V62H33Z" fill={`url(#${u}-wood)`} />
        <path d="M32 61H37V83H32Z" fill={`url(#${u}-wood)`} />
        <path d="M63 61H68V83H63Z" fill={`url(#${u}-wood)`} />
        <path
          d="M34 58.5H66"
          stroke="rgb(117 80 51)"
          strokeWidth="1"
          opacity=".55"
        />
        <path
          d="M31.5 62L37.5 70M68.5 62L62.5 70"
          stroke="rgb(74 47 34)"
          strokeWidth="2.4"
        />
        <path
          d="M42 68H58M42 74H58"
          stroke="rgb(78 49 40)"
          strokeWidth="1.2"
          opacity=".4"
        />
        <path
          d="M46 81L48 72M54 81L52 72"
          stroke="rgb(70 47 39)"
          strokeWidth=".9"
          opacity=".5"
        />
        <g stroke="rgb(51 32 26)" strokeWidth="1.1" opacity=".8">
          <path d="M1 71L33 77M1 76L33 82" />
          <path d="M6 72.5L7 76.5M14 74L15 78M22 75.5L23 79.5M30 77L31 81" />
          <path d="M7 76V86M17 77.5V86M28 80V86M7 81L18 86M28 82L17 86" />
        </g>
        <g stroke="rgb(51 32 26)" strokeWidth="1.1" opacity=".75">
          <path d="M67 77L99 71M67 82L99 76" />
          <path d="M73 76.5L72 80.5M81 75L80 79M89 73.5L88 77.5M97 72L96 76" />
          <path d="M73 81V86M83 79.5V86M93 78V86M73 82L83 86M93 83L83 86" />
        </g>
      </g>
      <path
        d="M0 9H100V13L93 12 87 14 72 12 60 13 54 12 46 14 25 12 15 13 10 12 0 14Z"
        fill="rgb(98 37 20)"
        stroke="none"
        opacity=".38"
      />
      {[false, true].map((right) => (
        <g
          key={String(right)}
          transform={right ? "translate(100 0) scale(-1 1)" : undefined}
        >
          <path
            d="M-1 13 7 10H9L0 24Z"
            fill="rgb(124 58 26)"
            opacity=".5"
            stroke="none"
          />
          <path d="M.2 20 8 10H10L.2 23Z" fill="rgb(134 65 34)" />
          <path d="M.2 20 8 10" stroke="rgb(222 132 64)" strokeWidth=".7" />
          <path d="M-1 10H1.3L1 60H-1Z" fill="rgb(130 59 30)" />
          <path d="M.7 12 .4 40" stroke="rgb(189 103 47)" />
          <path d="M-1 15H1.6V17H-1ZM-1 41H1.4V43H-1Z" fill="rgb(96 65 53)" />
          <path
            d="M0 48 3 50 5 57 2 60 6 68 4 76 11 86H0Z"
            fill="rgb(69 33 43)"
            stroke="none"
            opacity=".63"
          />
          <path
            d="M0 52 2.5 56 1.4 61 3.6 67 0 73Z"
            fill="rgb(136 63 51)"
            stroke="none"
            opacity=".6"
          />
        </g>
      ))}
      <g stroke="none" opacity=".55">
        <path
          d="M38 86 47 74H48L42 86M62 86 53 74H52L58 86"
          fill="rgb(124 74 60)"
        />
        <path
          d="M40 82H60L62 84H38ZM44 78H56L57 79H43ZM46 75H54L55 75.7H45Z"
          fill="rgb(99 62 54)"
        />
        <circle cx="50" cy="66" r="9" fill={`url(#${u}-glow)`} />
        <path d="M49 62H51V65H49Z" fill="rgb(242 169 76)" />
      </g>
      {[3, 97].map((x, i) => (
        <g key={x} transform={`translate(${x} ${i ? 36 : 28})`}>
          <path d={`M0 -2V${i ? -28 : -20}`} strokeWidth=".32" />
          <g className="party-lantern">
            <circle r="14" fill={`url(#${u}-glow)`} stroke="none" />
            <g style={{ transform: "scale(var(--ore-x,1),var(--ore-y,1))" }}>
              <path
                d="M-1.8 -1.7H1.8L2 .8 1.6 2H-1.6L-2 .8Z"
                fill="rgb(255 177 60)"
              />
              <path
                d="M-1.1 1.3Q-1.6 0 .3-1.3Q1.3 .4 .8 1.3Z"
                fill="rgb(255 238 141)"
                stroke="none"
              />
              <path
                d="M-2.1 -1.5 -1 -2.6H1L2.1 -1.5Z M-1.8 1.55H1.8V2.3H-1.8Z"
                fill="rgb(139 77 38)"
              />
            </g>
          </g>
        </g>
      ))}
    </g>
  );
}
