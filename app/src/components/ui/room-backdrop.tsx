import stillTall from "@/components/shell/home/img/front-tall.webp";
import stillWide from "@/components/shell/home/img/front-wide.webp";

/** The game's room, dimmed, behind the pages that are not a game: one place, not a black page. */
export function RoomBackdrop() {
  return (
    <picture className="room-backdrop" aria-hidden="true">
      <source media="(min-aspect-ratio: 1/1)" srcSet={stillWide} />
      <img src={stillTall} alt="" />
    </picture>
  );
}
