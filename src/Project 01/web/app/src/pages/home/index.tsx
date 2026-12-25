import { Cases } from "./cases";
import { DataBand } from "./data-band";
import { Hero } from "./hero";
import { MenuBand } from "./menu-band";
import { RetinaBand } from "./retina-band";
import { Team } from "./team";

export default function Home() {
  return <><Hero /><Cases /><RetinaBand /><MenuBand /><Team /><DataBand /></>;
}
