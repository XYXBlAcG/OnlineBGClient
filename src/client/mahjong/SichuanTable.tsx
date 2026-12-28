import type { SichuanTableProps } from "./SichuanShared";
import { SichuanTable2D } from "./SichuanTable2D";

export function SichuanTable(props: SichuanTableProps) {
  return <SichuanTable2D {...props} />;
}
