import { Audio, Sequence, staticFile } from "remotion";
import type { Cue } from "@/lib/quote-video/fx";
import { loopVolume, stageVolume, type StageSoundPlan } from "@/lib/prompt-story/stage/sound";

/**
 * ละครตัวเส้น's ambience (src/lib/prompt-story/stage/sound.ts stageSounds): the rain bed under the whole clip, each
 * troubled scene's loop over its scene, and the thunder and chime cues, all quieter while the voice speaks. No music.
 * `whooshes` are the joins' (fx.ts joinCues), given when the clip has the new look. The files are in this project's
 * public/fx (copied from remotion/sounds by the prepare step).
 */
export function StageSound({ plan, whooshes, scenes, total, fps }: {
  plan: StageSoundPlan; whooshes: Cue[]; scenes: { start: number; voiceSec: number }[]; total: number; fps: number;
}) {
  const cues = [...plan.cues, ...whooshes.map((c) => ({ file: c.sound, at: c.at, volume: c.volume }))];
  return (
    <>
      <Audio src={staticFile(`fx/${plan.bed}.mp3`)} loop volume={(f) => stageVolume("bed", f / fps, scenes, total)} />
      {plan.loops.map((l, k) => {
        const from = Math.round(l.from * fps);
        return (
          <Sequence key={`loop-${k}`} from={from} durationInFrames={Math.max(1, Math.round(l.to * fps) - from)}>
            <Audio src={staticFile(`fx/${l.file}.mp3`)} loop volume={(f) => loopVolume((from + f) / fps, l, scenes, total)} />
          </Sequence>
        );
      })}
      {cues.map((c, k) => (
        <Sequence key={`cue-${k}`} from={Math.round(c.at * fps)} durationInFrames={Math.round(3.2 * fps)}>
          <Audio src={staticFile(`fx/${c.file}.mp3`)} volume={c.volume} />
        </Sequence>
      ))}
    </>
  );
}
