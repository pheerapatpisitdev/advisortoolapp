import { Audio, Sequence, staticFile } from "remotion";
import type { Cue } from "@/lib/quote-video/fx";
import { spanVolume, type StageSoundPlan, type StageSpan } from "@/lib/prompt-story/stage/sound";

/**
 * ละครตัวเส้น's ambience (src/lib/prompt-story/stage/sound.ts stageSounds): the rain bed under each run of rain scenes,
 * each troubled scene's loop over its scene, and the thunder and chime cues, the bed and the loops quieter while the
 * voice speaks. No music. `whooshes` are the joins' (fx.ts joinCues), given when the clip has the new look. The files
 * are in this project's public/fx (copied from remotion/sounds by the prepare step).
 *
 * A looped Audio's volume curve is extended over the whole span (loopVolumeCurveBehavior "extend"): Remotion's
 * default starts the curve again at each pass of the file, so a span longer than its file would fade in again and
 * never fade out.
 */
export function StageSound({ plan, whooshes, scenes, total, fps }: {
  plan: StageSoundPlan; whooshes: Cue[]; scenes: { start: number; voiceSec: number }[]; total: number; fps: number;
}) {
  const cues = [...plan.cues, ...whooshes.map((c) => ({ file: c.sound, at: c.at, volume: c.volume }))];
  const span = (kind: "bed" | "loop", sp: StageSpan, key: string) => {
    const from = Math.round(sp.from * fps);
    return (
      <Sequence key={key} from={from} durationInFrames={Math.max(1, Math.round(sp.to * fps) - from)}>
        <Audio src={staticFile(`fx/${sp.file}.mp3`)} loop loopVolumeCurveBehavior="extend" volume={(f) => spanVolume(kind, (from + f) / fps, sp, scenes, total)} />
      </Sequence>
    );
  };
  return (
    <>
      {plan.rain.map((sp, k) => span("bed", sp, `rain-${k}`))}
      {plan.loops.map((sp, k) => span("loop", sp, `loop-${k}`))}
      {cues.map((c, k) => (
        <Sequence key={`cue-${k}`} from={Math.round(c.at * fps)} durationInFrames={Math.round(3.2 * fps)}>
          <Audio src={staticFile(`fx/${c.file}.mp3`)} volume={c.volume} />
        </Sequence>
      ))}
    </>
  );
}
