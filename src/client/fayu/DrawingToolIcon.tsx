const paths = {
  brush: "M4 16 15 5l4 4L8 20l-5 1zM15 5l2-2q1-1 2 0l2 2q1 1 0 2l-2 2M4 16l4 4",
  eraser: "M4 16q-2-2 0-4l8-8q2-2 4 0l5 5q1 1 0 2l-9 10H9zM8 9l8 8M11 21h10",
  line: "M4 20 20 4",
  rect: "M3 5h18v14H3z",
  ellipse: "M22 12a10 8 0 1 1-20 0 10 8 0 1 1 20 0",
  sticker: "m12 2 3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z",
  select: "M9 19C-2 17 1 4 12 4s13 12 3 14C5 21 5 12 9 14q3 1 0 7",
  fill: "m3 12 9-9 9 9-9 9zM3 12h18M6 2l6 7M21 16l-2 4q2 3 4 0z",
  undo: "M9 5 3 11l6 6M3 11h10q8 0 8 8",
  redo: "M15 5l6 6-6 6m6-6H11q-8 0-8 8",
};
export function DrawingToolIcon({ tool }: { tool: keyof typeof paths }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[tool]} />
    </svg>
  );
}
