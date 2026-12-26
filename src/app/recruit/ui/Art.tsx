import { cardArt, homesArt, sceneArt, type CardArt, type SceneArt } from "@/lib/recruit/art";

/** The drawings of src/lib/recruit/art.ts on a page: strings made from numbers alone, with nobody's typing in them. */
export function Card({ art }: { art: CardArt }) {
  return <svg className="tk-art" viewBox="0 0 160 110" aria-hidden="true" dangerouslySetInnerHTML={{ __html: cardArt(art) }} />;
}

export function Scene({ art, className = "" }: { art: SceneArt; className?: string }) {
  const { box, body } = sceneArt(art);
  return <svg className={`tk-scene ${className}`} viewBox={box} aria-hidden="true" dangerouslySetInnerHTML={{ __html: body }} />;
}

export function Homes({ n }: { n: number }) {
  const { box, body } = homesArt(n);
  return <svg className="tk-scene" viewBox={box} aria-hidden="true" dangerouslySetInnerHTML={{ __html: body }} />;
}
